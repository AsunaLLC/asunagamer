// PAGE 2 — right page of spread 2-3. Confident, then incompetent.
window.PAGE = {
  number: 2, folio: [1530, 2372],
  panels: [
    { id: 'p1', rect: [960, 90, 560, 1380], img: 'art/baked/p2-1.png', focus: [0.42, 0.5] },
    { id: 'p2', rect: [80, 90, 862, 700], img: 'art/baked/p2-2.png', focus: [0.38, 0.5] },
    { id: 'p3', rect: [524, 806, 418, 664], img: 'art/p2-3.png', focus: [0.5, 0.5] },
    { id: 'p4', rect: [80, 806, 434, 664], img: 'art/p2-4.png', focus: [0.55, 0.5] },
    // 5: borderless, bleeds L/R/bottom
    { id: 'p5', rect: [-10, 1500, 1620, 910], border: false, img: 'art/p2-5.png', focus: [0.5, 0.5] },
    // 6: small inset overlapping lower left of 5
    { id: 'p6', rect: [190, 1990, 330, 330], halo: 12, img: 'art/p2-6.png', focus: [0.5, 0.42] },
  ],
  overlay: P => ({
    balloons: [
      { who: 'm', text: "It's a washing machine. I'll manage.", x: 1250, y: 210, w: 250, size: 32, tail: P('p1', 0.3, 0.55) },
    ],
    sfx: [
      { text: 'SHOVE', size: 80, from: [560, 880], to: [760, 860], jitter: 16, seed: 3, style: 'outline' },
      { text: 'SHOVE', size: 70, from: [700, 1390], to: [900, 1370], jitter: 16, seed: 8, style: 'outline' },
      { text: 'tink...', font: 'brush', size: 44, from: [110, 880], to: [290, 870], jitter: 12, style: 'outline', outline: 6 },
      { text: 'tink-tink-tink', font: 'brush', size: 42, size2: 30, from: [110, 1430], to: [400, 1640], ctrl: [180, 1590], jitter: 20, bounce: 18, style: 'outline', outline: 6, seed: 4 },
      { text: 'SKRTCH', size: 96, from: [780, 2240], to: [1080, 2215], jitter: 18, bounce: 14, seed: 12 },
      { text: 'SKRTCH', size: 84, from: [1150, 2290], to: [1420, 2260], jitter: 18, bounce: 14, seed: 19 },
    ],
  }),
};
function xy([x, y]) { return { x, y }; }
