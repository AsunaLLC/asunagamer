// PAGE 7 — left page of spread 6-7. Aftermath and a quiet bonding beat. Page turn.
window.PAGE = {
  number: 7, folio: [70, 2372],
  panels: [
    { id: 'p1', rect: [80, 90, 1440, 560], img: 'art/p7-1.png', focus: [0.5, 0.3] },
    { id: 'p2', rect: [1250, 545, 250, 250], halo: 12, img: 'art/p7-2.png', focus: [0.5, 0.42] },
    // 3: panorama, bleeds left/right
    { id: 'p3', rect: [-10, 820, 1620, 500], edges: [1, 0, 1, 0], img: 'art/baked/p7-3.png', focus: [0.5, 0.3] },
    { id: 'p4', rect: [80, 1336, 1440, 490], img: 'art/p7-4.png', focus: [0.5, 0.27] },
    // 5: porthole
    { id: 'p5', rect: [1030, 1846, 490, 490], shape: 'ellipse', img: 'art/p7-5.png', focus: [0.5, 0.5], stroke: 6 },
    { id: 'p6', rect: [80, 1856, 900, 474], img: 'art/p7-6.png', focus: [0.5, 0.5] },
  ],
  overlay: P => ({
    balloons: [
      { text: 'Okay. It never happened.', x: 1400, y: 190, w: 170, size: 28, tail: P('p1', 0.8, 0.25) },
      { who: 'm', text: 'Agreed.', x: 470, y: 170, w: 200, size: 32, tail: P('p1', 0.35, 0.4) },
      { type: 'wobble', text: "...I don't want to know.", x: 1120, y: 750, w: 190, size: 24, tail: [1250, 700, 20, 0.1] },
      { type: 'small', text: 'For the record, nobody can see the line inside that cap.', x: 1050, y: 900, w: 330, size: 25, tail: P('p3', 0.58, 0.28) },
      { type: 'small', who: 'm', text: "It's a terrible design.", x: 330, y: 920, w: 220, size: 25, tail: P('p3', 0.39, 0.3) },
      { text: 'So you actually write them? The puzzles?', x: 1261, y: 1430, w: 210, size: 27, rx: 165, ry: 120, tail: P('p4', 0.62, 0.2) },
      { who: 'm', text: 'Every one.', x: 383, y: 1430, size: 30, rx: 180, ry: 125, tail: P('p4', 0.33, 0.32) },
      { text: 'Why is the third one always so hard?', x: 1320, y: 1700, w: 230, size: 25, tail: P('p4', 0.66, 0.36) },
      { type: 'wobble', who: 'm', text: "If they're all easy, nobody comes back tomorrow.", x: 1410, y: 1915, w: 200, size: 22, tail: P('p5', 0.5, 0.3) },
      { type: 'wobble', who: 'm', text: '...I like it when people come back.', x: 1420, y: 2280, w: 190, size: 21, tail: P('p5', 0.5, 0.5), seed: 5 },
    ],
    sfx: [
      { text: 'fwap', font: 'brush', size: 40, from: [1300, 815], to: [1420, 805], jitter: 12, style: 'outline', outline: 5 },
      { text: 'ding!', font: 'brush', size: 64, from: [720, 1880], to: [900, 1860], jitter: 14, style: 'outline', outline: 7 },
    ],
  }),
};
