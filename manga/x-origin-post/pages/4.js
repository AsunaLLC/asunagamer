// Image 4/4 — "Night one." The rescued sketch pinned first among real game sketches; a meter with a question mark.
window.PAGE = {
  size: [1536, 2048],
  panels: [
    { id: 'a', rect: [-10, -10, 1556, 2068], border: false, img: 'art/baked/x4-board.png', focus: [0.5, 0.42] },
    { id: 'b', rect: [40, 1660, 740, 350], halo: 14, img: 'art/x4-smug.png', focus: [0.6, 0.45], zoom: 1.15 },
  ],
  overlay: P => ({
    links: [[1, 2]],
    avoid: [
      { name: 'Mewtex', in: 'a', box: [...P('a', 0.34, 0.38), ...P('a', 0.78, 0.66)], mouth: P('a', 0.5, 0.63) },
      { name: 'mug', in: 'a', box: [...P('a', 0.11, 0.6), ...P('a', 0.3, 0.68)] },
      { name: 'Mewtex (inset)', in: 'b', box: [...P('b', 0.4, 0.1), ...P('b', 0.9, 0.95)], mouth: P('b', 0.6, 0.62) },
      { name: 'the board sketches', in: 'a', box: [...P('a', 0.03, 0.02), ...P('a', 0.55, 0.33)] },
    ],
    balloons: [
      { type: 'captionDark', who: 'm', text: 'Night one.', x: 1300, y: 110, size: 60 },
      { by: 'Mewtex', who: 'm', text: 'No deadline this time.', x: 295, y: 870, w: 280, size: 52 },
      { by: 'Mewtex', who: 'm', text: 'It just has to be good.', x: 255, y: 1180, w: 260, size: 52, tail: [478, 1318, 30, 0.1], near: 330 },
      { by: 'Mewtex (inset)', who: 'm', text: 'Soon.', x: 160, y: 1760, size: 54, tail: P('b', 0.37, 0.62), near: 300 },
    ],
  }),
};
