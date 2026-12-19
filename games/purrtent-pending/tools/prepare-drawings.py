#!/usr/bin/env python3
"""
Build Purrtent Pending's puzzles from tools/machines.json.

For every machine it fetches the patent drawing sheet, whitens titles, names
and signatures, crops the figures, encodes a 1-bit WebP and turns the part
markers (authored in sheet pixels) into percentages of the final image. Then it
writes the payloads:

  - content/levels/purrtent-pending.json  (the level library, ids kept stable)
  - the purrtent-pending puzzle inside the daily file named in machines.json

Not part of the build. Needs Python 3 with Pillow, NumPy and SciPy, plus
PyMuPDF for sheets that come as USPTO PDFs.

    python3 games/purrtent-pending/tools/prepare-drawings.py           # write payloads
    python3 games/purrtent-pending/tools/prepare-drawings.py --check D # overlay PNGs in D

See SOURCES.md for the patents and why they are public domain.
"""
import base64
import io
import json
import os
import re
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
CACHE = os.path.join(os.environ.get("TMPDIR", "/tmp"), "purrtent-pending-pages")
INK = (0x2A, 0x1B, 0x3D)  # --pp-ink
LONG_SIDE = 600
SHEET_WIDTH = 2320  # Google Patents page images; PDFs are rendered to match
LETTERS = "ABCDEFGH"


def sheet(src: str) -> Image.Image:
    """A drawing sheet, downloaded once. `<pdf url>#page=N` picks a page of a USPTO PDF."""
    url, _, page = src.partition("#page=")
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, re.sub(r"[^A-Za-z0-9.-]+", "_", url.split("/")[-1]))
    if not os.path.exists(path):
        subprocess.run(["curl", "-sfL", "-o", path, url], check=True)
    if page:
        import fitz  # PyMuPDF

        doc = fitz.open(path)
        pdf_page = doc[int(page) - 1]
        pix = pdf_page.get_pixmap(dpi=round(72 * SHEET_WIDTH / pdf_page.rect.width))
        return Image.frombytes("RGB", (pix.width, pix.height), pix.samples).convert("L")
    return Image.open(path).convert("L")


def prepare(m: dict) -> tuple[Image.Image, list[dict]]:
    """The drawing as RGBA ink on transparent, and its parts with x/y in percent."""
    page = sheet(m["sheet"])
    draw = ImageDraw.Draw(page)
    for w in m.get("wipes", []):
        draw.rectangle(w, fill=255)
    x0, y0, x1, y1 = m["crop"]
    px = np.array(page.crop((x0, y0, x1, y1)))

    # Drop scan specks: dark blobs under 40 px.
    dark = px < 160
    labels, n = ndimage.label(dark, structure=np.ones((3, 3)))
    sizes = ndimage.sum(dark, labels, range(1, n + 1))
    px = px.copy()
    px[np.isin(labels, np.where(sizes < 40)[0] + 1)] = 255

    # Trim to the ink, with a margin.
    ys, xs = np.where(px < 160)
    pad = 16
    tx0, ty0 = max(xs.min() - pad, 0), max(ys.min() - pad, 0)
    tx1, ty1 = min(xs.max() + pad, px.shape[1]), min(ys.max() + pad, px.shape[0])
    px = px[ty0:ty1, tx0:tx1]
    w, h = tx1 - tx0, ty1 - ty0

    img = Image.fromarray(px)
    scale = LONG_SIDE / max(img.size)
    img = img.resize((round(img.size[0] * scale), round(img.size[1] * scale)), Image.LANCZOS)
    ink = np.clip((255 - np.array(img).astype(np.float32) - 30) / (225 - 30), 0, 1)
    out = Image.new("RGBA", img.size, INK + (0,))
    out.putalpha(Image.fromarray((np.round(ink) * 255).astype(np.uint8)))

    parts = []
    for p in m["parts"]:
        ax, ay = p["at"]
        parts.append({**p, "x": round((ax - x0 - tx0) / w * 100, 1), "y": round((ay - y0 - ty0) / h * 100, 1)})
    # Letters in reading order (rows of roughly a tenth of the height), so they hint nothing.
    order = sorted(parts, key=lambda p: (round(p["y"] / 10), p["x"]))
    for letter, p in zip(LETTERS, order):
        p["id"] = letter
    return out, parts


def payload(m: dict) -> dict:
    img, parts = prepare(m)
    buf = io.BytesIO()
    img.save(buf, "WEBP", lossless=True, quality=100, method=6)
    by_role = lambda role: [p for p in parts if p["role"] == role]
    start = by_role("start")
    assert len(start) == 1, f"{m['title']}: needs one start part"
    chain = sorted(by_role("chain"), key=lambda p: p["order"])
    return {
        "image": "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode(),
        "title": m["title"],
        "patent": m["patent"],
        "year": m["year"],
        "inventors": m["inventors"],
        "figure": m["figure"],
        "action": m["action"],
        "job": m["job"],
        "parts": [{"id": p["id"], "name": p["name"], "x": p["x"], "y": p["y"]} for p in sorted(parts, key=lambda p: p["id"])],
        "start": start[0]["id"],
        "chain": [p["id"] for p in chain],
        "note": m["note"],
    }


def check(m: dict, key: str, out_dir: str) -> None:
    """The final drawing on cream with numbered markers, for checking placement by eye."""
    img, parts = prepare(m)
    W = 520
    s = W / img.size[0]
    img = img.resize((W, round(img.size[1] * s)))
    bg = Image.new("RGB", img.size, (255, 250, 240))
    bg.paste(img, (0, 0), img)
    d = ImageDraw.Draw(bg)
    colors = {"start": (255, 140, 0), "chain": (123, 92, 255), "decoy": (200, 0, 80)}
    for p in parts:
        cx, cy = p["x"] / 100 * bg.size[0], p["y"] / 100 * bg.size[1]
        d.ellipse((cx - 11, cy - 11, cx + 11, cy + 11), outline=colors[p["role"]], width=3)
        tag = p["id"] + (str(p["order"]) if p["role"] == "chain" else "")
        d.text((cx + 13, cy - 7), f"{tag} {p['name']}", fill=colors[p["role"]])
    d.text((4, 4), f"{key}: {m['title']} US {m['patent']}", fill=(0, 0, 0))
    bg.save(os.path.join(out_dir, f"{key}.png"))


def splice_daily(path: str, game: str, puzzle: dict) -> None:
    """Replace one game's puzzle inside a day file, leaving the rest of the file untouched."""
    text = open(path, encoding="utf-8").read()
    at = text.index(f'"game": "{game}"')
    key = text.index('"puzzle":', at)
    start = text.index("{", key)
    depth, i = 0, start
    while True:
        c = text[i]
        if c == '"':
            i += 1
            while text[i] != '"':
                i += 2 if text[i] == "\\" else 1
        elif c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                break
        i += 1
    indent = " " * (key - text.rindex("\n", 0, key) - 1)
    body = json.dumps(puzzle, indent=2, ensure_ascii=False).replace("\n", "\n" + indent)
    open(path, "w", encoding="utf-8").write(text[:start] + body + text[i + 1 :])


def main() -> None:
    spec = json.load(open(os.path.join(HERE, "machines.json"), encoding="utf-8"))
    machines = spec["machines"]
    if "--check" in sys.argv:
        out_dir = sys.argv[sys.argv.index("--check") + 1]
        os.makedirs(out_dir, exist_ok=True)
        only = sys.argv[sys.argv.index("--check") + 2 :]
        for key, m in machines.items():
            if not only or key in only:
                check(m, key, out_dir)
        return
    built = {key: payload(m) for key, m in machines.items()}
    for key, b in built.items():
        print(f"{key}: {len(b['image'])} chars, chain {b['start']} > {' > '.join(b['chain'])}", file=sys.stderr)
    puzzle = lambda keys: {"machines": [built[k] for k in keys], "source": spec["source"]}
    daily = spec["daily"]
    splice_daily(os.path.join(ROOT, daily["file"]), "purrtent-pending", puzzle(daily["machines"]))
    levels = [{"id": lv["id"], "name": lv["name"], "puzzle": puzzle(lv["machines"])} for lv in spec["levels"]]
    with open(os.path.join(ROOT, "content", "levels", "purrtent-pending.json"), "w", encoding="utf-8") as f:
        json.dump({"game": "purrtent-pending", "levels": levels}, f, indent=2, ensure_ascii=False)
        f.write("\n")


if __name__ == "__main__":
    main()
