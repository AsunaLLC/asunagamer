/** The how-to-play walkthrough, drawn with the game's own room. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { CELLS, cellAt, type Piece } from "./logic";
import { sightTable } from "./sight";
import { CAT_SVG, createRoom, layoutOf, LOOKOUT, LOOKOUT_SVG, type RoomView, trayItem } from "./view";

// A small demo room, not a real puzzle: different from any day's room.
const FURNITURE: Piece[] = [
  { kind: "sofa", cells: [[1, 1], [1, 2]] },
  { kind: "shelf", cells: [[3, 3], [4, 3], [5, 3]] },
  { kind: "box", cells: [[0, 4]] },
  { kind: "plant", cells: [[3, 0]] },
  { kind: "table", cells: [[2, 5]] },
];
const CUSHIONS: [number, number][] = [[0, 0], [0, 2], [2, 1], [2, 3], [4, 1], [4, 5], [5, 0], [1, 4], [5, 5], [3, 5]];
const CATS = [cellAt(0, 0), cellAt(4, 1)];
const A = cellAt(2, 2);
const B = cellAt(4, 4);

const layout = layoutOf(FURNITURE, CUSHIONS);
const blocked = Array.from({ length: CELLS }, (_, c) => layout.kinds[c] !== null);
const sight = sightTable(blocked);
const seen = (at: number) => new Set([...Array(CELLS).keys()].filter((t) => sight[at]![t]));
const count = (at: number) => CATS.filter((c) => sight[at]![c]).length;
const cleared = new Set([...layout.cushions].filter((c) => sight[B]![c]));

const base: RoomView = { shade: new Set(), looks: [], shown: null, lookout: null, placed: [null, null], marks: new Set(), cats: null, live: false };

function scene(view: Partial<RoomView>, tray: boolean[] = [false, false, false]) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-room"));
    const room = createRoom(layout, false);
    room.set({ ...base, ...view });
    wrap.appendChild(room.node);
    const items = [
      tray[0] ? trayItem(LOOKOUT, "Lookout", LOOKOUT_SVG, false) : null,
      tray[1] ? trayItem("cat0", "Cat 1", CAT_SVG, false) : null,
      tray[2] ? trayItem("cat1", "Cat 2", CAT_SVG, false) : null,
    ].filter((x): x is HTMLButtonElement => x !== null);
    if (items.length) wrap.appendChild(el("div", "tray demo-tray")).append(...items);
  };
}

const lookA = { at: A, seen: count(A) };
const lookB = { at: B, seen: count(B) };

export const INTRO: IntroOptions = {
  title: "Nap Spotter",
  tagline: "Two cats are napping behind the furniture. Drop a lookout, learn how many it can see, and find them both.",
  rules: [
    "Two cats nap on two of the cushions. Furniture blocks the view.",
    "Drag the lookout onto a floor tile and press Look: it says how many cats it can see.",
    "It sees in straight lines from the middle of its tile to the middle of another, every direction. Furniture a line touches, even at a corner, blocks it. The tiles it saw are shaded.",
    "Put both cats on cushions and press Check. You get one check: find both cats to clear it (a random guess rarely does), and a wrong check loses.",
    "Every look and the check use a try. Find them within Mewtex's par for Purrfect; the one spare try still clears it.",
  ],
  demo: [
    { caption: "Two cats are napping on two of the round cushions. You can't see them yet.", render: scene({}, [true, true, true]) },
    { caption: "Drag the lookout onto any floor tile, then press Look.", render: scene({ lookout: A }, [false, true, true]) },
    {
      caption: "It sees along straight lines, every direction. Furniture blocks a line, even one that only grazes a corner. It saw 1 cat in the shaded tiles.",
      duration: 4800,
      render: scene({ lookout: A, looks: [lookA], shown: 0, shade: seen(A) }, [false, true, true]),
    },
    {
      caption: "Look from somewhere else. This one sees no cats, so no shaded cushion has a cat: tap them to mark them.",
      duration: 4800,
      render: scene({ lookout: B, looks: [lookA, lookB], shown: 1, shade: seen(B), marks: cleared }, [false, true, true]),
    },
    {
      caption: "Put both cats on the cushions that fit every look, and press Check. One check: right wins, wrong loses.",
      duration: 4200,
      render: scene({ lookout: B, looks: [lookA, lookB], placed: CATS, marks: cleared }),
    },
    { caption: "Found them both. Finishing within Mewtex's par is Purrfect.", render: scene({ looks: [lookA, lookB], placed: CATS, cats: CATS }) },
    {
      caption: "Every look and the check use a try, and you get par plus one. Pick your looks well.",
      render(stage) {
        const lives = createLives(5);
        lives.update(2);
        stage.appendChild(el("div", "demo-lives")).appendChild(lives.node);
      },
    },
  ],
};
