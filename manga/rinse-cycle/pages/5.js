// PAGE 5 — THE SPILL (left page of spread 4-5). Reads right-to-left, top-to-bottom.
window.PAGE = {
  number: 5, folio: [70, 2372],
  panels: [
    // Row 1 (fast, tight gutters)
    { id: 'p1', rect: [814, 90, 706, 440], img: 'art/baked/p5-1.png', focus: [0.5, 0.5] },
    { id: 'p2', rect: [80, 90, 712, 440], img: 'art/baked/p5-2.png', fit: 'contain', zoom: 1.04, focus: [0.5, 0.5] },
    // 3: full-width strip, 2 mm gutters
    { id: 'p3', rect: [80, 544, 1440, 280], img: 'art/baked/p5-3.png', focus: [0.5, 0.5] },
    // 4: diagonal slash
    { id: 'p4', poly: [[80, 960], [1520, 838], [1520, 1110], [80, 1232]], img: 'art/p5-4.png', focus: [0.47, 0.4], rot: 24, zoom: 1.3, free: true, stroke: 6 },
    // 5: small isolated insert floating in white
    { id: 'p5', rect: [655, 1350, 290, 290], img: 'art/baked/p5-5-sign.png', stroke: 4 },
    // 6: frozen two-shot
    { id: 'p6', rect: [80, 1720, 1440, 340], img: 'art/p5-6.png', fit: 'cover', zoom: 1.0, focus: [0.5, 0.53] },
    // 7: eye strip, bleeds left/right, split by a thin centre gutter
    { id: 'p7a', rect: [808, 2150, 800, 180], img: 'art/p5-7a.png', focus: [0.5, 0.47], edges: [1, 0, 1, 1] },
    { id: 'p7b', rect: [-8, 2150, 800, 180], img: 'art/p5-7b.png', focus: [0.5, 0.47], edges: [1, 1, 1, 0] },
  ],
  overlay: P => ({
    balloons: [
      { type: 'wobble', who: 'm', text: "...I didn't bring detergent.", x: 1395, y: 180, w: 200, size: 29, tail: P('p1', 0.72, 0.17) },
      { text: 'Use mine. Just a capful.', x: 520, y: 150, w: 190, size: 28, tail: [380, 215, 24, -0.15] },
      { text: "The line's inside the cap.", x: 170, y: 175, w: 150, size: 26, tail: [270, 230, 24, -0.2] },
      { type: 'wobble', text: 'Wait, hold it from the—', x: 300, y: 620, w: 260, size: 28, tail: [84, 730, 26, 0.1] },
    ],
    sfx: [
      { text: 'wobble', font: 'brush', size: 46, from: [960, 640], to: [1170, 670], ctrl: [1065, 600], jitter: 18, bounce: 14, seed: 4 },
      { text: 'wobble', font: 'brush', size: 40, from: [1220, 730], to: [1410, 710], ctrl: [1320, 765], jitter: 18, bounce: 14, seed: 9 },
      { text: 'SPLRTCH', size: 240, size2: 330, from: [110, 1310], to: [930, 830], ctrl: [470, 1150], jitter: 12, bounce: 30, seed: 21, outline: 16 },
      { text: 'drip.', font: 'brush', size: 30, from: [850, 1590], to: [925, 1594], jitter: 6 },
      { text: 'whirrrr...', font: 'brush', size: 24, from: [1290, 2025], to: [1450, 2020], jitter: 6, style: 'black', outline: 6 },
    ],
    labels2: [],
    draw: [(L, { el }) => {
      const t = el('text', { x: 800, y: 2240, 'font-size': 44, 'font-family': 'TalkB', 'text-anchor': 'middle', 'dominant-baseline': 'central', stroke: '#fff', 'stroke-width': 10, 'paint-order': 'stroke' }, L.top);
      t.textContent = '...';
    }],
  }),
};
function xy([x, y]) { return { x, y }; }
