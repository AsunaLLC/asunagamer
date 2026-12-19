// PAGE 6 — THE LAUGH (right page of spread 6-7). Opens on the splash after the page turn.
const SPL = { s: 1.05 * 1.12 }; // splash scale (page px per image px), see placement below
window.PAGE = {
  number: 6, folio: [1530, 2372],
  panels: [
    // 1: splash, bleeds top/left/right; image extends below the border so the paw can break out
    { id: 's', rect: [-10, -10, 1620, 1450], edges: [0, 0, 1, 0], stroke: 6, img: 'art/p6-1.png', fit: 'contain', zoom: 1.12,
      free: true, focus: [0.5, 0.5], offset: [0, 1440 - 880 * SPL.s - (715 - 1024 * SPL.s / 2)], fadeTop: 0.22,
      burst: { under: true, center: [800, 760], count: 220, inner: 160, seed: 3 },
      pops: [[[1150, 800], [1220, 790], [1300, 800], [1325, 880], [1300, 950], [1240, 975], [1175, 950], [1150, 900]]] },
    { id: 'p2', rect: [818, 1478, 702, 520], img: 'art/p6-2.png', focus: [0.55, 0.5] },
    { id: 'p3', rect: [80, 1478, 718, 520], img: 'art/p6-3.png', focus: [0.5, 0.5] },
    { id: 'p4', rect: [80, 2030, 1440, 300], img: 'art/p6-4.png', fit: 'contain', zoom: 2.6, free: true, focus: [0.5, 0.53] },
  ],
  overlay: P => ({
    sfx: [
      { text: 'BWAHAHAHAHA', size: 280, size2: 150, from: [60, 340], to: [1530, 250], ctrl: [800, 70], jitter: 14, bounce: 26, seed: 6, outline: 18 },
      { text: 'PFFFHAHAHA', size: 74, size2: 92, from: P('s', 0.6, 0.45), to: P('s', 0.9, 0.47), ctrl: P('s', 0.75, 0.39), jitter: 16, bounce: 10, seed: 13, style: 'outline' },
      { text: 'AHAHA-SNRK!', size: 70, size2: 96, from: P('s', 0.09, 0.6), to: P('s', 0.42, 0.63), ctrl: P('s', 0.25, 0.54), jitter: 16, bounce: 10, seed: 17, style: 'outline' },
      { text: 'SNRK', size: 80, from: [1440, 2090], to: [1590, 2120], jitter: 14, seed: 2 },
    ],
    balloons: [
      { type: 'wobble', text: "I've been coming here for three years—", x: 1415, y: 1650, w: 180, size: 26, tail: [1265, 1650, 24, 0.15] },
      { type: 'wobble', text: '—and nothing like this has EVER—', x: 900, y: 1560, w: 140, size: 24, tail: [1000, 1640, 22, -0.2], seed: 7 },
      { who: 'm', text: "Please. Don't finish that sentence.", x: 250, y: 1590, w: 250, size: 31, tail: P('p3', 0.4, 0.35) },
      { type: 'shout', text: 'Stop *LOOKING* at it!', x: 640, y: 2040, w: 300, size: 30, tail: [520, 2150, 34, 0.1], seed: 4 },
      { type: 'shout', who: 'm', text: '*YOU* stop looking at it!', x: 1260, y: 2300, w: 330, size: 28, tail: [1050, 2220, 34, -0.1], seed: 9 },
    ],
  }),
};
