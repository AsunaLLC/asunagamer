/** The how-to-play walkthrough, drawn with the game's own garden. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { boardOf, DEMO, knowledge } from "./logic";
import { createGarden } from "./view";

const board = boardOf(DEMO.puzzle);
const first = DEMO.firstTry;
const afterFirst = knowledge({ guesses: [first] }, board);
const solved = knowledge({ guesses: [first, board.route] }, board);
const none = new Map<number, boolean>();

/** A garden that draws `walk` tile by tile over `known`. */
function drawing(walk: readonly number[], known: ReadonlyMap<number, boolean>, from = 1, every = 150) {
  return (stage: HTMLElement) => {
    const g = createGarden("Demo garden");
    stage.appendChild(el("div", "demo-garden")).appendChild(g.node);
    let n = from;
    const show = () => g.set({ start: board.start, end: board.end, known, path: walk.slice(0, n) });
    show();
    const timer = setInterval(() => {
      if (!g.node.isConnected || n >= walk.length) return clearInterval(timer);
      n++;
      show();
    }, every);
  };
}

function still(known: ReadonlyMap<number, boolean>, path: readonly number[], note?: string) {
  return (stage: HTMLElement) => {
    const g = createGarden("Demo garden");
    const wrap = stage.appendChild(el("div", "demo-garden"));
    wrap.appendChild(g.node);
    g.set({ start: board.start, end: board.end, known, path });
    if (note) wrap.appendChild(el("p", "demo-note", note));
  };
}

export const INTRO: IntroOptions = {
  title: "Catwalk",
  tagline: "Mewtex's cat took a secret stroll across the garden. Retrace every step.",
  rules: [
    "The cat walked from the cat flap to its bowl, never on the same tile twice.",
    "Mewtex tells you how many tiles it walked. Drag from the flap to draw a walk exactly that long.",
    "Send the cat: tiles it really stepped on light up, the rest go dark. Clues stay on the board.",
    "Five tries. Find the walk in two for a Purrfect.",
  ],
  demo: [
    {
      caption: "The cat walked 15 tiles from the flap (left) to its bowl (right). Which ones?",
      render: still(none, [board.start], "15 tiles"),
    },
    {
      caption: "Drag from the flap to draw a walk exactly 15 tiles long.",
      duration: 3600,
      render: drawing(first, none),
    },
    {
      caption: "Send the cat. Lit tiles are on its walk; dark ones are not. 8 of 15 lit.",
      duration: 3600,
      render: still(afterFirst, first),
    },
    {
      caption: "Grab your walk anywhere and drag a new way: keep the lit tiles, dodge the dark.",
      duration: 4200,
      render: drawing(board.route, afterFirst, 2, 220),
    },
    {
      caption: "Every tile lit: you retraced the walk in 2 tries. Purrfect!",
      render: still(solved, board.route),
    },
    {
      caption: "Each walk you send costs a paw. You have five.",
      render(stage) {
        const lives = createLives(5);
        lives.update(3);
        stage.appendChild(el("div", "demo-lives")).appendChild(lives.node);
      },
    },
  ],
};
