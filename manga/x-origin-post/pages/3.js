// Image 3/4 — "The bin." The manager lets the same sketch fall; Mewtex rescues it (same sheet, uncrumpled).
window.PAGE = {
  size: [1536, 2048],
  panels: [
    { id: 'a', rect: [-10, -10, 1556, 900], edges: [0, 0, 1, 0], img: 'art/x3-drop.png', focus: [0.5, 0.45] },
    { id: 'b', rect: [-10, 910, 1556, 1148], edges: [1, 0, 0, 0], img: 'art/x3-rescue.png', focus: [0.5, 0.52] },
    { id: 'c', rect: [1100, 1640, 400, 360], halo: 14, img: 'art/baked/x3-badge.png', focus: [0.45, 0.6], zoom: 1.2 },
  ],
  overlay: P => ({
    links: [[1, 2]],
    avoid: [
      { name: 'manager', in: 'a', box: [...P('a', 0.75, 0.02), ...P('a', 0.92, 0.36)], mouth: P('a', 0.788, 0.273) },
      { name: 'manager ear', in: 'a', box: [...P('a', 0.715, 0.2), ...P('a', 0.75, 0.3)] },
      { name: 'manager hand', in: 'a', box: [...P('a', 0.04, 0.2), ...P('a', 0.3, 0.42)] },
      { name: 'the falling sheet', in: 'a', box: [...P('a', 0.08, 0.42), ...P('a', 0.38, 0.8)] },
      { name: 'manager arm', in: 'a', box: [...P('a', 0.3, 0.3), ...P('a', 0.68, 0.62)] },
      { name: 'Mewtex', in: 'b', box: [...P('b', 0.29, 0.4), ...P('b', 0.6, 0.6)], mouth: P('b', 0.45, 0.56) },
    ],
    balloons: [
      { by: 'manager', text: 'Puzzles are a waste of time.', x: 1286, y: 532, w: 380, size: 40, tail: [1240, 388, 34, 0.1], near: 160 },
      { by: 'Mewtex', who: 'm', text: "I’m taking this with me.", x: 1150, y: 1060, w: 380, size: 52 },
      { by: 'Mewtex', who: 'm', text: 'Find someone else for Monday.', x: 1240, y: 1320, w: 360, size: 48, tail: P('b', 0.625, 0.53), near: 360 },
    ],
    sfx: [
      { text: 'FWIP...', font: 'brush', size: 84, from: [595, 680], to: [905, 710], jitter: 8, style: 'outline', outline: 9 },
    ],
  }),
};
