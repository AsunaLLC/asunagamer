/** The how-to-play walkthrough, drawn with the game's own rug. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { boardOf, CELLS, DEMO, lineCells } from "./logic";
import { createFort, type FortView, totalNote } from "./view";

const board = boardOf(DEMO);
const blank = board.heights.map(() => 0);
// A wrong guess that still fits every shadow (one of the forts that fit).
const wrong = board.candidates.find((f) => f.some((h, i) => h !== board.heights[i]))!;
const lamp = [...Array(8).keys()].find((l) => lineCells(l).some((c) => wrong[c] !== board.heights[c]))!;

function rug(view: Partial<FortView>, note?: number) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-fort"));
    const f = createFort(false);
    wrap.appendChild(f.node);
    f.set({ ...board, heights: blank, seen: new Set(), lit: new Set(), selected: null, armed: null, compare: true, ...view });
    const heights = view.heights ?? blank;
    if (note !== undefined) wrap.appendChild(totalNote(note, board.total, heights.every((h, i) => !board.footprint[i] || h > 0)));
  };
}

function filling(target: readonly number[]) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-fort"));
    const f = createFort(false);
    wrap.appendChild(f.node);
    const order = [...Array(CELLS).keys()].filter((c) => board.footprint[c]);
    let n = 0;
    const show = () => {
      const heights = target.map((h, i) => (order.slice(0, n).includes(i) ? h : 0));
      f.set({ ...board, heights, seen: new Set(), lit: new Set(), selected: order[n] ?? null, armed: null, compare: true });
    };
    show();
    const timer = setInterval(() => {
      if (!f.node.isConnected || n >= order.length) return clearInterval(timer);
      n++;
      show();
    }, 300);
  };
}

export const INTRO: IntroOptions = {
  title: "Purrojection",
  tagline: "Mewtex built a box fort and only shows you its shadows. Rebuild it, box for box.",
  rules: [
    "Every square of the rug holds 0 to 4 boxes. You see the fort's shadows and footprint, and how many boxes there are.",
    "The bars below show each column's tallest stack; the bars on the right, each row's.",
    "Set every stack and build. A fort that doesn't fit the shadows is refused for free; a wrong one costs a paw.",
    "A lamp along a row or column shows its stacks, for a paw. You can spend Mewtex's par, plus one spare.",
  ],
  demo: [
    { caption: "Boxes stand on the purple squares. The bars are the fort's shadows from the front and the side.", render: rug({}, 0) },
    { caption: "Set each stack's height. Shadow bars turn purple with a paw when your fort casts the same shadow, and get a red X when they can't.", duration: 4200, render: filling(wrong) },
    { caption: "Every shadow matches, but it's not Mewtex's fort. A wrong build costs a paw.", render: rug({ heights: wrong }, board.total) },
    {
      caption: "Tap a lamp twice to light a row or column, for a paw. Now you know those stacks.",
      render: rug({ heights: wrong.map((h, i) => (lineCells(lamp).includes(i) ? board.heights[i]! : h)), lit: new Set([lamp]), seen: new Set(lineCells(lamp)) }),
    },
    { caption: "When only one fort fits everything you know, build it. Matching Mewtex's par is Purrfect.", render: rug({ heights: board.heights }, board.total) },
    {
      caption: "Lamps and wrong builds cost paws. Going past par uses your one spare: choose your lamps well.",
      render(stage) {
        const lives = createLives(3);
        lives.update(1);
        stage.appendChild(el("div", "demo-lives")).appendChild(lives.node);
      },
    },
  ],
};
