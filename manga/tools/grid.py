"""Draw a labelled pixel grid over crops of panel art, for reading exact coordinates.
    python3 manga/tools/grid.py <out.png> <image.png>[:x0,y0,x1,y1[:step[:zoom]]] [...]
Labels are absolute image pixels (not crop-relative), so read corners straight off the grid.
Several specs stack vertically into one sheet (saves image-viewing budget)."""
import sys
from PIL import Image, ImageDraw

def grid(src, box=None, step=100, zoom=1.0):
    im = Image.open(src).convert('RGB')
    box = box or (0, 0, im.width, im.height)
    im = im.crop(box); im = im.resize((int(im.width * zoom), int(im.height * zoom)))
    d = ImageDraw.Draw(im); x0, y0 = box[:2]
    for x in range((x0 // step + 1) * step, box[2], step):
        X = (x - x0) * zoom; d.line([(X, 0), (X, im.height)], fill=(255, 0, 0)); d.text((X + 2, 2), str(x), fill=(255, 0, 0))
    for y in range((y0 // step + 1) * step, box[3], step):
        Y = (y - y0) * zoom; d.line([(0, Y), (im.width, Y)], fill=(0, 0, 255)); d.text((2, Y + 2), str(y), fill=(0, 0, 255))
    return im

if __name__ == '__main__':
    if len(sys.argv) < 3: sys.exit(__doc__)
    outs = []
    for spec in sys.argv[2:]:
        parts = spec.split(':')
        box = tuple(map(int, parts[1].split(','))) if len(parts) > 1 and parts[1] else None
        outs.append(grid(parts[0], box, int(parts[2]) if len(parts) > 2 else 100, float(parts[3]) if len(parts) > 3 else 1.0))
    S = Image.new('RGB', (max(o.width for o in outs), sum(o.height + 6 for o in outs)), 'white'); y = 0
    for o in outs: S.paste(o, (0, y)); y += o.height + 6
    S.save(sys.argv[1])
