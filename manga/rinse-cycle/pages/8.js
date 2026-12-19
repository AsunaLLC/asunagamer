// PAGE 8 — resolution (single page). Warm payoff, last gag, next-morning button.
window.PAGE = {
  number: 8, folio: [1530, 2372],
  panels: [
    { id: 'p1', rect: [80, 80, 1440, 300], img: 'art/p8-1.png', focus: [0.5, 0.55] },
    // 2: borderless, soft vignette
    { id: 'p2', rect: [880, 396, 640, 754], border: false, vignette: true, img: 'art/p8-2.png', focus: [0.5, 0.45] },
    { id: 'p3', rect: [80, 396, 780, 754], img: 'art/baked/p8-3.png', focus: [0.6, 0.5] },
    { id: 'p4', rect: [80, 1166, 1440, 540], img: 'art/baked/p8-4.png', focus: [0.5, 0.53] },
    { id: 'p5', rect: [1160, 1790, 360, 540], img: 'art/baked/p8-5.png', zoom: 2.2, focus: [0.576, 0.671] },
    // 6: final panel, bleeds bottom
    { id: 'p6', rect: [80, 1790, 1064, 620], edges: [1, 1, 0, 1], img: 'art/p8-6.png', focus: [0.5, 0.5] },
    { id: 'p6i', rect: [100, 2090, 420, 270], halo: 12, img: 'art/p8-6i.png', focus: [0.5, 0.45] },
  ],
  overlay: P => ({
    balloons: [
      { type: 'small', who: 'm', text: "Oh, it's warm.", x: 1330, y: 310, size: 26, tail: [1080, 370, 22, 0.1] },
      { text: 'There. Now you look like you again.', x: 1360, y: 480, w: 220, size: 26, tail: P('p2', 0.45, 0.2) },
      { text: "There's literally a sign.", x: 720, y: 520, w: 180, size: 26, tail: P('p3', 0.9, 0.3) },
      { type: 'wobble', who: 'm', text: "It says sitting. I'm lying down.", x: 300, y: 1040, w: 230, size: 25, tail: P('p3', 0.45, 0.55) },
      { text: "I'm here most Thursdays. Bring your own soap.", x: 1180, y: 1270, w: 300, size: 26, tail: P('p4', 0.3, 0.3) },
      { type: 'small', who: 'm', text: '...Thursdays. Got it.', x: 1350, y: 1600, w: 200, size: 24, tail: P('p4', 0.69, 0.6) },
      { type: 'caption', text: 'The next morning.', x: 800, y: 1748, size: 26, upper: false },
      { who: 'm', text: "Let's see you beat me today.", x: 400, y: 2140, w: 170, size: 22, tail: P('p6i', 0.45, 0.35) },
      { type: 'captionDark', text: 'END.', x: 1060, y: 2340, size: 30 },
    ],
    sfx: [
      { text: 'fwoomph', font: 'brush', size: 60, from: [180, 160], to: [470, 140], jitter: 14, style: 'outline', outline: 7 },
      { text: 'purrrrrr', font: 'brush', size: 40, from: [1180, 1110], to: [1500, 1060], ctrl: [1350, 1120], jitter: 10, bounce: 8, style: 'outline', outline: 5 },
      { text: 'PFFT—SNRK!', size: 100, size2: 130, from: [120, 2030], to: [700, 1960], ctrl: [400, 2040], jitter: 16, bounce: 16, seed: 8 },
    ],
  }),
};
function xy([x, y]) { return { x, y }; }
