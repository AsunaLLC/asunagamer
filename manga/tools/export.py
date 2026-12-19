"""Combine rendered pages into the chapter PDF (reading order) and right-to-left spread previews.
    python3 manga/tools/export.py <chapterDir>
Reads <chapterDir>/export/page-<N>.png, writes <chapterDir>/export/<chapter>.pdf and spread-<R>-<L>.png
(right-to-left book: page 1 stands alone; then spreads 2|3, 4|5, ... with the even page on the right)."""
import re, sys
from pathlib import Path
from PIL import Image

def main(ch):
    ch = Path(ch).resolve(); ex = ch / 'export'
    files = sorted(ex.glob('page-*.png'), key=lambda p: int(re.findall(r'\d+', p.stem)[0]))
    if not files: sys.exit(f'no pages in {ex}; run render.mjs first')
    ims = [Image.open(f).convert('RGB') for f in files]
    for f, im in zip(files, ims):
        assert im.size == ims[0].size, (f, im.size)
    pdf = ex / f'{ch.name}.pdf'
    ims[0].save(pdf, save_all=True, append_images=ims[1:], resolution=200, quality=92)
    for r in range(2, len(ims), 2):  # r = right page (read first), r+1 = left page
        w, h = ims[0].size
        S = Image.new('RGB', (2 * w, h), 'white'); S.paste(ims[r], (0, 0)); S.paste(ims[r - 1], (w, 0))
        S.resize((w, h // 2)).save(ex / f'spread-{r}-{r + 1}.png')
    print('wrote', pdf.name, f'({len(ims)} pages) and', len(range(2, len(ims), 2)), 'spreads')

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
