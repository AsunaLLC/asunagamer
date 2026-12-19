// Image 1/4 — "Before Purrhaps." His cubicle sits in the right-hand row; the monitor faces him; the side idea is planted.
window.PAGE = {
  size: [1536, 2048],
  panels: [
    { id: 'a', rect: [-10, -10, 1556, 1000], edges: [0, 0, 1, 0], img: 'art/x1-office.png', zoom: 1.3, focus: [0.44, 0.615] },
    // over-the-shoulder: the sheet faces Mewtex, who is drawing on it
    { id: 'b', rect: [-10, 1010, 1556, 1048], edges: [1, 0, 0, 0], img: 'art/x1-notepad.png', focus: [0.5, 0.5] },
  ],
  overlay: P => ({
    avoid: [
      { name: 'Mewtex (office)', in: 'a', box: [...P('a', 0.37, 0.57), ...P('a', 0.5, 0.66)] },
      { name: 'Mewtex (close-up)', in: 'b', box: [...P('b', 0.53, 0.03), ...P('b', 1, 1)] },
      { name: 'the sketch', in: 'b', box: [...P('b', 0.13, 0.57), ...P('b', 0.6, 0.97)] },
    ],
    balloons: [
      { type: 'captionDark', who: 'm', text: 'Before Purrhaps.', x: 1150, y: 135, size: 60 },
      { type: 'captionDark', who: 'm', text: 'I built dashboards.', x: 330, y: 900, size: 52 },
      { type: 'captionDark', who: 'm', text: 'In between, I drew this.', x: 330, y: 1530, size: 52 },
    ],
  }),
};
