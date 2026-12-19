// PAGE 4 — right page of spread 4-5. Noa's reveal, rapport, the puzzle-fan beat.
window.PAGE = {
  number: 4, folio: [1530, 2372],
  panels: [
    { id: 'p1', rect: [940, 90, 580, 1500], img: 'art/p4-1.png', focus: [0.47, 0.5] },
    { id: 'p2', rect: [80, 90, 842, 730], img: 'art/baked/p4-2.png', focus: [0.42, 0.5] },
    { id: 'p3', rect: [80, 836, 842, 754], img: 'art/p4-3.png', focus: [0.45, 0.5] },
    { id: 'p4', rect: [100, 1415, 225, 220], shape: 'round', radius: 50, halo: 12, img: 'art/p4-4.png', focus: [0.45, 0.5] },
    { id: 'p5', rect: [1230, 1650, 290, 680], img: 'art/p4-5.png', focus: [0.5, 0.5] },
    { id: 'p6', rect: [540, 1650, 670, 680], img: 'art/p4-6.png', focus: [0.47, 0.5] },
    { id: 'p7', rect: [80, 1650, 440, 680], img: 'art/p4-7.png', focus: [0.5, 0.62] },
  ],
  overlay: P => ({
    balloons: [
      { text: "Hi. I'm Noa. Are you okay?", x: 1400, y: 200, w: 200, size: 30, tail: P('p1', 0.5, 0.1) },
      { type: 'caption', text: 'NOA KESTREL, 21, architecture student, zero hours of sleep.', x: 1230, y: 1500, w: 480, size: 24 },
      { type: 'wobble', who: 'm', text: 'I had it under control.', x: 640, y: 190, w: 200, size: 30, tail: P('p2', 0.55, 0.36) },
      { type: 'small', text: 'Sure.', x: 870, y: 430, size: 26, tail: [930, 470, 20, 0.1] },
      { text: 'Coffee?', x: 560, y: 900, size: 30, tail: P('p3', 0.62, 0.2) },
      { type: 'wobble', who: 'm', text: '...Long night.', x: 230, y: 960, size: 26, tail: P('p3', 0.2, 0.5) },
      { text: 'This clasp is so cute.', x: 470, y: 1500, w: 180, size: 26, tail: [320, 1520, 24, 0.1] },
      { text: 'Wait. Are you... the Purrhaps cat?', x: 1375, y: 1760, w: 210, size: 26, tail: P('p5', 0.5, 0.36) },
      { who: 'm', text: 'You play it?', x: 1050, y: 1730, size: 32, tail: P('p6', 0.6, 0.3) },
      { text: 'Every morning. Two Purrfects and a Great today. Meter says I beat you.', x: 720, y: 2195, w: 300, size: 24, tail: [545, 2270, 24, 0.1] },
      { type: 'wobble', who: 'm', text: '...You beat me.', x: 300, y: 1760, size: 26, tail: P('p7', 0.45, 0.72) },
      { type: 'thought', who: 'm', text: "Tomorrow's will be harder.", x: 300, y: 1930, w: 300, size: 24 },
    ],
  }),
};
