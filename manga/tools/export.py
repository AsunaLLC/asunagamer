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
        assert im.size == (1600, 2400), (f, im.size)
    pdf = ex / f'{ch.name}.pdf'
    ims[0].save(pdf, save_all=True, append_images=ims[1:], resolution=200, quality=92)
    for r in range(2, len(ims), 2):  # r = right page (read first), r+1 = left page
        S = Image.new('RGB', (3200, 2400), 'white'); S.paste(ims[r], (0, 0)); S.paste(ims[r - 1], (1600, 0))
        S.resize((1600, 1200)).save(ex / f'spread-{r}-{r + 1}.png')
    print('wrote', pdf.name, f'({len(ims)} pages) and', len(range(2, len(ims), 2)), 'spreads')

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
