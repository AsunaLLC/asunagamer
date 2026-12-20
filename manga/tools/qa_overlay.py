"""Draw QA geometry (keep-out boxes red, mouths green, balloons/tails blue) over rendered pages.
    QA_GEOM=1 node manga/tools/render.mjs <chapterDir>; python3 manga/tools/qa_overlay.py <chapterDir> <out.png> [scale]"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw
ch = Path(sys.argv[1]); scale = float(sys.argv[3]) if len(sys.argv) > 3 else 0.3
tiles = []
for g in sorted((ch / 'export').glob('qa-*.json')):
    n = g.stem[3:]; im = Image.open(ch / 'export' / f'page-{n}.png').convert('RGB'); d = ImageDraw.Draw(im)
    geo = json.loads(g.read_text())
    for z in geo.get('avoid', []):
        d.rectangle(z['box'], outline=(255, 0, 0), width=6); d.text((z['box'][0] + 8, z['box'][1] + 8), z['name'], fill=(255, 0, 0))
        if z.get('mouth'): x, y = z['mouth']; d.ellipse([x - 14, y - 14, x + 14, y + 14], fill=(0, 200, 0))
    for b in geo.get('balloons', []):
        d.ellipse([b['x'] - b['rx'], b['y'] - b['ry'], b['x'] + b['rx'], b['y'] + b['ry']], outline=(0, 0, 255), width=5)
        for t in b['tails']: d.line([b['x'], b['y'], t[0], t[1]], fill=(0, 0, 255), width=5)
    tiles.append(im.resize((int(im.width * scale), int(im.height * scale))))
S = Image.new('RGB', (sum(t.width + 8 for t in tiles), max(t.height for t in tiles)), 'white'); x = 0
for t in tiles: S.paste(t, (x, 0)); x += t.width + 8
S.save(sys.argv[2])
