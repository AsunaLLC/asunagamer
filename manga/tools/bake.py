"""Bake in-world text into panel art so it sits on the surface: perspective (quad), optional
cylinder curvature, surface masking (ink stays on paper, goes behind occluders), multiply-blend
ink that keeps the surface shading, ink wear/grain, and neon / backlit-display modes."""
import cv2, numpy as np, sys, runpy
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
F = str(Path(__file__).resolve().parent / 'fonts') + '/'
FONTS = {
    'marker': F + 'permanentmarker-PermanentMarker-Regular.ttf',
    'hand': F + 'gochihand-GochiHand-Regular.ttf',
    'stencil': F + 'oswald-Oswald.ttf',
    'neon': F + 'nunito-Nunito.ttf',
    'lcd': F + 'vt323-VT323-Regular.ttf',
    'ui': F + 'nunito-Nunito.ttf',
}
SS = 4  # supersampling of the flat text canvas

def font(name, size, weight=None):
    f = ImageFont.truetype(FONTS[name], size)
    if weight:
        try: f.set_variation_by_axes([weight])
        except Exception: pass
    return f

def flat_text(w, h, lines, fname, margin=0.1, weight=None, align='center', jitter=0.0, seed=0,
              stroke=0, fill_frac=1.0, ys=None, sizes=None, spacing=0.12):
    """Render lines into a w x h (flat) canvas, auto-fitting the largest size. Returns float alpha."""
    W, H = int(w * SS), int(h * SS)
    im = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(im)
    mw, mh = W * (1 - 2 * margin), H * (1 - 2 * margin)
    rng = np.random.default_rng(seed)
    def measure(sz):
        f = font(fname, sz, weight)
        bb = [d.textbbox((0, 0), l, font=f, stroke_width=stroke) for l in lines]
        return f, bb
    if sizes is None:
        lo, hi = 4, 2000
        while hi - lo > 1:
            mid = (lo + hi) // 2
            f, bb = measure(mid)
            tw = max(b[2] - b[0] for b in bb); th = sum(b[3] - b[1] for b in bb) * (1 + spacing)
            (lo, hi) = (mid, hi) if tw <= mw and th <= mh * fill_frac else (lo, mid)
        szs = [lo] * len(lines)
    else:
        szs = [int(s * H) for s in sizes]
    fonts_ = [font(fname, s, weight) for s in szs]
    bbs = [d.textbbox((0, 0), l, font=f_, stroke_width=stroke) for l, f_ in zip(lines, fonts_)]
    total = sum(b[3] - b[1] for b in bbs) * (1 + spacing)
    y = (H - total) / 2
    for i, (l, f_, b) in enumerate(zip(lines, fonts_, bbs)):
        lw, lh = b[2] - b[0], b[3] - b[1]
        if align == 'center': x = (W - lw) / 2
        elif align == 'right': x = W * (1 - margin) - lw
        else: x = W * margin
        yy = ys[i] * H - lh / 2 if ys else y
        layer = Image.new('L', (W, H), 0)
        ImageDraw.Draw(layer).text((x - b[0], yy - b[1]), l, font=f_, fill=255, stroke_width=stroke, stroke_fill=255)
        if jitter:
            layer = layer.rotate(rng.normal(0, jitter), resample=Image.BICUBIC, center=(W / 2, yy + lh / 2))
        im = Image.fromarray(np.maximum(np.array(im), np.array(layer)))
        y += lh * (1 + spacing)
    return np.array(im).astype(np.float32) / 255

def greek(w, h, rows, margin=0.1, seed=0, thick=0.45, gaps=None):
    """Unreadable 'text' lines: rows of word-length rounded bars (for printouts nobody should read).
    gaps: row indexes left empty (paragraph breaks)."""
    W, H = int(w * SS), int(h * SS)
    im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
    rng = np.random.default_rng(seed)
    x0, x1 = W * margin, W * (1 - margin)
    pitch = H * (1 - 2 * margin) / rows; bh = pitch * thick
    for r in range(rows):
        if gaps and r in gaps: continue
        y = H * margin + r * pitch + (pitch - bh) / 2
        end = x1 - (rng.uniform(0.2, 0.55) * (x1 - x0) if (r + 1 in (gaps or [])) or r == rows - 1 else rng.uniform(0, 0.08) * (x1 - x0))
        x = x0
        while x < end:
            wl = min(rng.uniform(0.05, 0.16) * (x1 - x0), end - x)
            if wl > bh: d.rounded_rectangle([x, y, x + wl, y + bh], radius=bh / 2, fill=255)
            x += wl + bh * 1.1
    return np.array(im).astype(np.float32) / 255

def cylinder(a, strength):
    """Compress text toward the left/right edges as if wrapped on a cylinder (strength 0..1)."""
    H, W = a.shape
    u = np.linspace(-1, 1, W)
    th = u * strength * np.pi / 2
    src = np.sin(th) / np.sin(strength * np.pi / 2) if strength else u
    mapx = ((src + 1) / 2 * (W - 1)).astype(np.float32)
    mapx = np.tile(mapx, (H, 1)); mapy = np.tile(np.arange(H, dtype=np.float32)[:, None], (1, W))
    return cv2.remap(a, mapx, mapy, cv2.INTER_LINEAR)

def warp(a, quad, shape):
    H, W = a.shape
    src = np.float32([[0, 0], [W, 0], [W, H], [0, H]])
    M = cv2.getPerspectiveTransform(src, np.float32(quad))
    return cv2.warpPerspective(a, M, (shape[1], shape[0]), flags=cv2.INTER_AREA if False else cv2.INTER_LINEAR)

def wear(a, amount, seed, scale=6):
    """Break up ink: low-frequency blotches + fine grain, like marker on paper / worn print."""
    if not amount: return a
    rng = np.random.default_rng(seed)
    h, w = a.shape
    n1 = cv2.GaussianBlur(rng.random((h, w)).astype(np.float32), (0, 0), scale)
    n1 = (n1 - n1.min()) / (np.ptp(n1) + 1e-6)
    n2 = rng.random((h, w)).astype(np.float32)
    keep = np.clip((n1 - amount * 0.75) * 3 + 0.5, 0, 1) * (1 - amount * 0.35 * (n2 > 0.6))
    return a * keep

def surface_mask(img, lo, hi, close=7):
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    m = np.clip((g - lo) / max(hi - lo, 1), 0, 1)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((close, close), np.uint8))
    return cv2.GaussianBlur(m, (0, 0), 0.8)

def apply(img, job):
    q = job['quad']
    e = lambda i, j: np.hypot(*(np.subtract(q[i], q[j])))
    w = (e(0, 1) + e(3, 2)) / 2; h = (e(0, 3) + e(1, 2)) / 2
    a = greek(w, h, job['greek'], job.get('margin', 0.1), job.get('seed', 0), job.get('thick', 0.45), job.get('gaps')) if job.get('greek') else \
        flat_text(w, h, job['lines'], job['font'], margin=job.get('margin', 0.1), weight=job.get('weight'),
                  align=job.get('align', 'center'), jitter=job.get('jitter', 0), seed=job.get('seed', 0),
                  stroke=job.get('stroke', 0), fill_frac=job.get('fill', 1.0), ys=job.get('ys'),
                  sizes=job.get('sizes'), spacing=job.get('spacing', 0.12))
    if job.get('dots'):  # LED dot matrix in flat space
        H, W = a.shape; p = int(job['dots'] * SS)
        yy, xx = np.mgrid[0:H, 0:W]
        dots = (((xx % p) - p / 2) ** 2 + ((yy % p) - p / 2) ** 2 < (p * 0.42) ** 2).astype(np.float32)
        a = cv2.GaussianBlur(a, (0, 0), SS * 0.8) > 0.35
        a = a.astype(np.float32) * dots
    if job.get('curve'): a = cylinder(a, job['curve'])
    A = warp(a, q, img.shape[:2])
    A = cv2.GaussianBlur(A, (0, 0), job.get('soft', 0.6))
    A = wear(A, job.get('wear', 0.0), job.get('seed', 0) + 7, job.get('wearScale', 5))
    out = img.astype(np.float32)
    mode = job.get('mode', 'ink')
    if mode == 'ink':
        if job.get('mask'): A = A * surface_mask(img, *job['mask'])
        ink = job.get('ink', 25) / 255; op = job.get('opacity', 0.93)
        out = out * (1 - A[..., None] * op * (1 - ink))
    elif mode == 'neon':
        core = A
        glow = cv2.GaussianBlur(A, (0, 0), job.get('glow', 7)) * 1.6
        halo = cv2.GaussianBlur(A, (0, 0), job.get('glow', 7) * 3) * 0.9
        L = np.clip(np.maximum.reduce([core, glow * 0.85, halo * 0.5]), 0, 1)[..., None]
        out = 255 - (255 - out) * (1 - L)
        # thin dark rim inside the tube like an inked outline
    elif mode == 'dead':
        tube = job.get('tube', 95)
        out = out * (1 - A[..., None]) + tube * A[..., None]
    elif mode == 'backlit':
        bleed = cv2.GaussianBlur(A, (0, 0), job.get('bleed', 1.6))
        if job.get('mask'): A = A * surface_mask(img, *job['mask']); bleed = bleed * surface_mask(img, *job['mask'])
        ink = job.get('ink', 40) / 255
        out = out * (1 - A[..., None] * 0.9 * (1 - ink)) * (1 - bleed[..., None] * 0.12)
    return np.clip(out, 0, 255).astype(np.uint8)

def bake(src, dst, jobs):
    img = cv2.imread(src)
    for j in jobs: img = apply(img, j)
    cv2.imwrite(dst, img)

def main(argv):
    """python3 manga/tools/bake.py <chapterDir> [key ...]
    Runs the JOBS dict in <chapterDir>/bake_jobs.py: art/<key>.png -> art/baked/<key>.png."""
    if not argv: sys.exit(main.__doc__)
    ch = Path(argv[0]).resolve()
    jobs = runpy.run_path(str(ch / 'bake_jobs.py'))['JOBS']
    keys = argv[1:] or list(jobs)
    (ch / 'art' / 'baked').mkdir(parents=True, exist_ok=True)
    for k in keys:
        src = ch / 'art' / f'{k}.png'
        if not src.exists(): sys.exit(f'missing {src}')
        bake(str(src), str(ch / 'art' / 'baked' / f'{k}.png'), jobs[k])
        print('baked', k)

if __name__ == '__main__':
    main(sys.argv[1:])
