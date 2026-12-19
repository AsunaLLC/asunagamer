// Image 2/4 — Off-panel voice; the manager hands over an assignment; his glare drops to the sketch.
window.PAGE = {
  size: [1536, 2048],
  panels: [
    { id: 'a', rect: [-10, -10, 1556, 530], edges: [0, 0, 1, 0], img: 'art/x2-shock.png', focus: [0.5, 0.42] },
    { id: 'b', rect: [-10, 540, 1556, 1518], edges: [1, 0, 0, 0], img: 'art/baked/x2-boss.png', focus: [0.5, 0.0] },
    { id: 'c', rect: [780, 1560, 730, 460], halo: 14, img: 'art/x2-look.png', focus: [0.5, 0.5] },
  ],
  overlay: P => ({
    avoid: [
      { name: 'Mewtex', in: 'a', box: [...P('a', 0.38, 0.2), ...P('a', 0.86, 0.75)] },
      { name: 'manager', in: 'b', box: [...P('b', 0.35, 0.04), ...P('b', 0.565, 0.19)], mouth: P('b', 0.48, 0.165) },
      { name: 'manager body', in: 'b', box: [...P('b', 0.06, 0.2), 676, P('b', 0, 0.75)[1]] }, // right part is under inset c
      { name: 'manager (desk)', in: 'c', box: [...P('c', 0, 0), ...P('c', 0.46, 1)] },
      { name: 'the sketch', in: 'c', box: [...P('c', 0.43, 0.38), ...P('c', 0.93, 0.87)] },
    ],
    balloons: [
      { text: 'Mewtex. Got a sec?', x: 290, y: 140, w: 300, size: 50, tail: [-10, 300, 40, -0.15], offPanel: true },
      { by: 'manager', text: 'Need a new dashboard by Monday. Thanks!', x: 1220, y: 800, w: 360, size: 48, tail: [902, 982, 34, 0.12] },
      { by: 'manager (desk)', type: 'small', text: "...What’s this?", x: 1300, y: 1575, w: 300, size: 44, tail: P('c', 0.46, 0.31), near: 400 },
    ],
  }),
};
