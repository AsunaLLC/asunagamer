#!/usr/bin/env python3
"""
Rebuild src/drawings/*.webp from the original US patent drawing sheets.

Not part of the build: the WebP files are committed. Run this only to change a
crop. Needs Python 3 with Pillow, NumPy and SciPy.

    python3 games/purrtent-pending/tools/prepare-drawings.py

See SOURCES.md for the patents and why they are public domain.
"""
import io
import os
import sys
import urllib.request

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "drawings")
CACHE = os.path.join(os.environ.get("TMPDIR", "/tmp"), "purrtent-pending-pages")

PAGES = "https://patentimages.storage.googleapis.com"
# id: (drawing sheet image, crop box, rectangles to whiten), in page pixels.
# The whitened areas hold titles, names, signatures and bits of other figures.
SHEETS = {
    "mousetrap": (f"{PAGES}/02/48/17/f7ed3ff49db5a9/US528671-drawings-page-1.png", (340, 700, 1620, 1490), []),
    "spring": (
        f"{PAGES}/16/7a/d9/b6760e095bc3cc/US2415012-drawings-page-3.png",
        (170, 1555, 1400, 2810),
        [(1050, 1550, 1410, 1840), (170, 1550, 1050, 1582), (990, 1550, 1410, 1625), (1185, 2730, 1410, 2820), (1150, 2796, 1186, 2812)],
    ),
    "straw": (
        f"{PAGES}/72/c4/d0/2cfcacb2c3b246/US2094268-drawings-page-1.png",
        (290, 620, 1345, 1830),
        [(1190, 880, 1345, 1830), (1080, 1350, 1195, 1440), (1290, 820, 1345, 880)],
    ),
    "mouse": (f"{PAGES}/61/52/df/b91ed9d5c62164/US3541541-drawings-page-1.png", (330, 1420, 2010, 2910), [(1430, 2770, 2010, 2910)]),
    "barcode": (
        f"{PAGES}/7c/8f/da/a94cbfbce1bd99/US2612994-drawings-page-1.png",
        (240, 2170, 1240, 2952),
        [(1200, 2860, 1240, 2952), (240, 2948, 1240, 2952)],
    ),
}

INK = (0x2A, 0x1B, 0x3D)  # --pp-ink
LONG_SIDE = 640
LEVELS = 2  # 1-bit ink: smallest files, and it keeps the printed look


def sheet(url: str) -> Image.Image:
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, os.path.basename(url))
    if not os.path.exists(path):
        urllib.request.urlretrieve(url, path)
    return Image.open(path).convert("L")


def prepare(url: str, box: tuple, wipes: list) -> Image.Image:
    page = sheet(url)
    draw = ImageDraw.Draw(page)
    for w in wipes:
        draw.rectangle(w, fill=255)
    px = np.array(page.crop(box))

    # Drop scan specks: dark blobs under 40 px.
    dark = px < 160
    labels, n = ndimage.label(dark, structure=np.ones((3, 3)))
    sizes = ndimage.sum(dark, labels, range(1, n + 1))
    px = px.copy()
    px[np.isin(labels, np.where(sizes < 40)[0] + 1)] = 255

    # Trim to the ink, with a small margin.
    ys, xs = np.where(px < 160)
    pad = 12
    px = px[max(ys.min() - pad, 0) : ys.max() + pad, max(xs.min() - pad, 0) : xs.max() + pad]

    img = Image.fromarray(px)
    scale = LONG_SIDE / max(img.size)
    img = img.resize((round(img.size[0] * scale), round(img.size[1] * scale)), Image.LANCZOS)

    ink = np.clip((255 - np.array(img).astype(np.float32) - 30) / (225 - 30), 0, 1)
    alpha = (np.round(ink * (LEVELS - 1)) * 255 / (LEVELS - 1)).astype(np.uint8)
    out = Image.new("RGBA", img.size, INK + (0,))
    out.putalpha(Image.fromarray(alpha))
    return out


def main() -> None:
    for name, (url, box, wipes) in SHEETS.items():
        img = prepare(url, box, wipes)
        buf = io.BytesIO()
        img.save(buf, "WEBP", lossless=True, quality=100, method=6)
        with open(os.path.join(OUT, f"{name}.webp"), "wb") as f:
            f.write(buf.getvalue())
        print(f"{name}: {img.size[0]}x{img.size[1]}, {len(buf.getvalue())} bytes", file=sys.stderr)


if __name__ == "__main__":
    main()
