/** The how-to-play walkthrough, drawn with the game's own garden. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { boardOf, brokenClues, DEMO, knowledge } from "./logic";
import { createGarden, createYard } from "./view";

const board = boardOf(DEMO.puzzle);
const first = DEMO.firstTry;
const known = knowledge(board);
const broke = brokenClues(first, board);

/** A garden with its edge clues. */
function yard(stage: HTMLElement, path: readonly number[], note?: string) {
  const g = createGarden("Demo garden");
  const y = createYard(g, board.rowCounts, board.colCounts);
  const wrap = stage.appendChild(el("div", "demo-garden"));
  wrap.appendChild(y.node);
  if (note) wrap.appendChild(el("p", "demo-note", note));
  const show = (p: readonly number[]) => g.set({ start: board.start, end: board.end, known, path: p });
  show(path);
  return { g, y, show };
}

/** Draw `walk` tile by tile. */
function drawing(walk: readonly number[], from = 1, every = 160) {
  return (stage: HTMLElement) => {
    const { g, show } = yard(stage, walk.slice(0, from));
    let n = from;
    const timer = setInterval(() => {
      if (!g.node.isConnected || n >= walk.length) return clearInterval(timer);
      n++;
      show(walk.slice(0, n));
    }, every);
  };
}

export const INTRO: IntroOptions = {
  title: "Catwalk",
  tagline: "Mewtex's cat took a secret stroll across the garden. Work out every step.",
  rules: [
    "The cat walked from the cat flap to its bowl, never using the same tile twice.",
    "The numbers on the edges say how many tiles the walk used in each row and each column. Paw prints are tiles it surely used.",
    "Only one walk fits every number. Drag from the flap to draw it, then submit.",
    "A wrong walk marks the numbers it broke in pink. Fix it and try again.",
    "You have three tries: 100 on the first, 70 on the second, 40 on the third.",
  ],
  demo: [
    {
      caption: "The cat walked from the flap (left) to its bowl (right). The numbers count its tiles in each row and column.",
      render: (stage) => yard(stage, [board.start], `${board.length} tiles in all`),
    },
    {
      caption: "A paw print is a tile the cat surely stepped on. Your walk must pass it.",
      render: (stage) => {
        const { g } = yard(stage, [board.start]);
        for (const c of board.given) g.tiles[c]?.classList.add("kit-pop");
      },
    },
    {
      caption: "Count as you go: draw a walk that fits every row and column, then submit.",
      duration: 3800,
      render: drawing(first),
    },
    {
      caption: `Not quite: this walk broke ${broke.rows.length + broke.cols.length} numbers, now pink. Rows 3 and 4 and columns 3 and 4 are off by one.`,
      duration: 4200,
      render: (stage) => yard(stage, first).y.setBroken(broke.rows, broke.cols),
    },
    {
      caption: "Fix the walk so every number fits. That's the cat's walk.",
      duration: 4200,
      render: drawing(board.route, 6, 200),
    },
    {
      caption: "Each walk you submit uses one try. You have three.",
      render(stage) {
        const lives = createLives(3);
        lives.update(2);
        lives.node.setAttribute("aria-hidden", "true");
        const counter = stage.appendChild(el("div", "demo-lives counter"));
        counter.append(lives.node, el("p", "tries-left", "2 tries left"));
      },
    },
  ],
};
