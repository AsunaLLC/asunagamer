// PAGE 1 — chapter opener (single page). Ends on Mewtex facing the unknown; page turn.
window.PAGE = {
  number: 1, folio: [70, 2372],
  panels: [
    // 1: establishing, bleeds top/left/right
    { id: 'p1', rect: [-10, -10, 1620, 1110], edges: [0, 0, 1, 0], stroke: 6, img: 'art/baked/p1-1.png', focus: [0.5, 0.5] },
    // 2: flashback oval, overlapping panel 1's bottom border
    { id: 'p2', rect: [840, 930, 660, 420], shape: 'ellipse', halo: 12, img: 'art/p1-2.png', focus: [0.5, 0.48], vignette: true, stroke: 4 },
    // 3: present-day close-up, left of 2, also overlapping
    { id: 'p3', rect: [360, 960, 420, 400], halo: 12, img: 'art/p1-3.png', focus: [0.5, 0.45] },
    // 4: tall low-angle door push (bottom right)
    { id: 'p4', rect: [1080, 1420, 440, 910], img: 'art/p1-4.png', focus: [0.45, 0.5] },
    // 5: wide POV of the washers (bottom left)
    { id: 'p5', rect: [80, 1420, 975, 910], img: 'art/baked/p1-5.png', focus: [0.33, 0.5] },
  ],
  overlay: P => ({
    balloons: [
      { type: 'captionDark', text: '11:40 p.m.', x: 1420, y: 80, size: 30, upper: false },
      { type: 'wobble', who: 'm', text: "...That's not coming out.", x: 470, y: 1040, w: 170, size: 26, tail: P('p3', 0.42, 0.33) },
    ],
    sfx: [
      { text: 'RINSE CYCLE', size: 200, from: [110, 215], to: [1260, 175], ctrl: [690, 150], jitter: 4, seed: 31, style: 'white', outline: 12 },
      { text: 'bzzt...', font: 'brush', size: 30, from: [1250, 380], to: [1360, 372], jitter: 20, style: 'outline', outline: 4 },
      { text: 'bzzt', font: 'brush', size: 26, from: [1300, 520], to: [1370, 515], jitter: 20, style: 'outline', outline: 4 },
      { text: 'SPLSH', font: 'brush', size: 74, from: [1300, 1270], to: [1540, 1330], ctrl: [1440, 1260], jitter: 18, seed: 5, style: 'outline' },
      { text: 'ding-a-ling', font: 'brush', size: 30, from: [1180, 1470], to: [1400, 1490], ctrl: [1290, 1450], jitter: 14, bounce: 8, style: 'outline', outline: 5 },
      { text: 'hmmmmmm', font: 'brush', size: 26, from: [560, 1470], to: [760, 1480], ctrl: [660, 1455], jitter: 6, bounce: 6, style: 'outline', outline: 4 },
      { text: 'hmmmmm', font: 'brush', size: 20, from: [760, 1520], to: [900, 1525], jitter: 6, bounce: 6, style: 'outline', outline: 3 },
    ],
  }),
};
function xy([x, y]) { return { x, y }; }
