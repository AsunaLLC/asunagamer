// PAGE 3 — left page of spread 2-3. Machine chaos, an unseen hand, silence. Page turn.
window.PAGE = {
  number: 3, folio: [70, 2372],
  panels: [
    { id: 'p1', rect: [80, 90, 1440, 380], img: 'art/p3-1.png', focus: [0.55, 0.45] },
    // band split by a steep diagonal gutter (upper left -> lower right); 2 read first (right wedge)
    { id: 'p2', poly: [[690, 486], [1520, 486], [1520, 1250], [1110, 1250]], img: 'art/baked/p3-2.png', rot: -8, zoom: 1.15, free: true, focus: [0.52, 0.5] },
    { id: 'p3', poly: [[80, 486], [655, 486], [1075, 1250], [80, 1250]], img: 'art/baked/p3-3.png', free: true, focus: [0.5, 0.56],
      pops: [circ(412, 103, 66), circ(553, 48, 64)] },
    // 4: borderless Dez floating in the gutter
    { id: 'p4', rect: [70, 1215, 300, 300], border: false, shape: 'ellipse', vignette: true, img: 'art/p3-4.png', focus: [0.5, 0.5] },
    { id: 'p5', rect: [1200, 1540, 320, 790], img: 'art/p3-5.png', focus: [0.45, 0.5] },
    { id: 'p6', rect: [80, 1540, 1090, 790], img: 'art/baked/p3-6.png', focus: [0.5, 0.5] },
  ],
  overlay: P => ({
    balloons: [
      { type: 'shout', who: 'm', text: 'HOW DO YOU TURN IT OFF?!', x: 300, y: 820, w: 210, size: 28, tail: P('p3', 0.4, 0.45), seed: 6 },
      { text: 'You have to hit it right there. Everyone who comes here knows.', x: 960, y: 1680, w: 330, size: 30, tail: [1185, 1700, 30, 0.1] },
      { type: 'small', text: "...Also, you're sitting on the lid sensor.", x: 1000, y: 1910, w: 260, size: 26, tail: [1185, 1900, 24, 0.1] },
    ],
    sfx: [
      { text: 'KA-CHUNK', size: 120, from: [1160, 200], to: [1500, 170], jitter: 14, seed: 5 },
      { text: 'beep beep beep beep', font: 'brush', size: 36, from: [720, 440], to: [1490, 425], ctrl: [1100, 470], jitter: 20, bounce: 16, style: 'outline', outline: 5, seed: 2 },
      { text: 'BRRRRAKKA', size: 120, size2: 200, from: [470, 1120], to: [1480, 1060], ctrl: [1000, 1220], jitter: 22, bounce: 40, seed: 14, outline: 16 },
      { text: 'THUNK', size: 110, from: [1170, 760], to: [1480, 700], jitter: 22, bounce: 24, seed: 23 },
      { text: 'THUNK', size: 90, from: [700, 1000], to: [960, 980], jitter: 22, bounce: 24, seed: 29 },
      { text: 'zzz', font: 'brush', size: 34, from: [250, 1250], to: [330, 1225], jitter: 16, style: 'outline', outline: 4 },
      { text: 'tonk.', font: 'brush', size: 48, from: [1290, 1660], to: [1430, 1660], jitter: 4, style: 'outline', outline: 6 },
      { text: 'whirrrr...', font: 'brush', size: 32, from: P('p6', 0.25, 0.62), to: P('p6', 0.42, 0.66), jitter: 8, bounce: 6, style: 'outline', outline: 5 },
    ],
  }),
};
function circ(cx, cy, r, rev) { const a = []; for (let i = 0; i < 24; i++) { const t = (rev ? -1 : 1) * i / 24 * 2 * Math.PI + Math.PI; a.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); } return a; }
function xy([x, y]) { return { x, y }; }
