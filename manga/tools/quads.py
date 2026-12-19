"""Find the 4 corners of a bright surface (paper notice, tape, screen) from a seed point.
    python3 manga/tools/quads.py <image.png> x,y[,threshold] [x,y[,threshold] ...]
Prints corners TL-ish first in contour order plus the area. Auto-detection leaks into adjoining white
areas (walls, other paper, highlights): if the area is huge or the quad hugs the image edge, read the
corners by hand from grid.py instead. Always verify on a grid before baking."""
import cv2, numpy as np, sys

def quad(img, seed, thr=200, close=5):
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    m = cv2.morphologyEx((g > thr).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((close, close), np.uint8))
    _, lab = cv2.connectedComponents(m)
    l = lab[seed[1], seed[0]]
    if l == 0: return None
    comp = (lab == l).astype(np.uint8) * 255
    cs, _ = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    c = max(cs, key=cv2.contourArea); hull = cv2.convexHull(c)
    for eps in np.linspace(0.01, 0.1, 40):
        ap = cv2.approxPolyDP(hull, eps * cv2.arcLength(hull, True), True)
        if len(ap) == 4: return ap.reshape(4, 2).tolist(), int(cv2.contourArea(c))
    return hull.reshape(-1, 2).tolist(), int(cv2.contourArea(c))

if __name__ == '__main__':
    if len(sys.argv) < 3: sys.exit(__doc__)
    im = cv2.imread(sys.argv[1])
    for spec in sys.argv[2:]:
        v = [int(t) for t in spec.split(',')]
        print(spec, quad(im, (v[0], v[1]), v[2] if len(v) > 2 else 200))
