/** The how-to-play walkthrough, drawn with the game's own bed and pieces on a made-up bed. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { DEMO } from "./demo-data";
import { boardOf, newState, type State, turned } from "./logic";
import { solve } from "./solver";
import { bedView, pieceNode } from "./view";


const board = boardOf(DEMO);
const answer = solve(board, 1)[0]!;

/** The bed with the first `n` pieces of the answer in place. */
function filled(n: number): State {
  const s = newState(board);
  for (const p of answer.slice(0, n)) {
    s.turns[p.piece] = p.turn;
    s.spots[p.piece] = p.spot;
  }
  return s;
}

function scene(stage: HTMLElement, state: State, note?: string) {
  const wrap = stage.appendChild(el("div", "demo"));
  const view = bedView(board, "Demo bed");
  view.set(state);
  wrap.appendChild(view.node);
  const tray = wrap.appendChild(el("div", "tray demo-tray"));
  board.pieces.forEach((cells, i) => {
    const slot = tray.appendChild(el("div", "slot"));
    slot.style.setProperty("--span", String(Math.max(...cells.map(([r, c]) => Math.max(r, c))) + 1));
    slot.appendChild(pieceNode(turned(cells, state.turns[i] ?? 0), i));
    if (state.spots[i]) slot.classList.add("empty");
  });
  if (note) wrap.appendChild(el("p", "demo-note", note));
  return { view, tray };
}

/** Pieces going in one at a time. */
function filling(from: number, to: number, every = 900) {
  return (stage: HTMLElement) => {
    let n = from;
    let s = scene(stage, filled(n));
    const timer = setInterval(() => {
      if (!stage.isConnected || n >= to) return clearInterval(timer);
      n++;
      stage.replaceChildren();
      s = scene(stage, filled(n));
      s.view.node.querySelector(`[data-piece="${answer[n - 1]!.piece}"]`)?.classList.add("landed");
    }, every);
  };
}

export const INTRO: IntroOptions = {
  title: "Purrcel",
  tagline: "Mewtex cut the cat bed into odd pieces. Fit them all back in, with no gaps.",
  rules: [
    "Fit every piece into the cat bed with no gaps.",
    "Drag a piece onto the bed, or tap it and then the bed (or use the arrow keys).",
    "Tap a piece and press Turn to turn it.",
    "Each piece you put down is a move. Use as few as you can.",
  ],
  demo: [
    {
      caption: "Mewtex cut the cat bed into pieces. Every square of the bed needs one.",
      render: (stage) => void scene(stage, filled(0)),
    },
    {
      caption: "Tap a piece, then press Turn to give it a quarter turn.",
      duration: 3600,
      render(stage) {
        const piece = answer[0]!.piece;
        const target = answer[0]!.turn;
        let t = (target + 1) % 4;
        const s = newState(board);
        const draw = () => {
          stage.replaceChildren();
          s.turns[piece] = t;
          const { tray } = scene(stage, s);
          tray.children[piece]?.classList.add("tapped");
        };
        draw();
        const timer = setInterval(() => {
          if (!stage.isConnected || t === target) return clearInterval(timer);
          t = (t + 1) % 4;
          draw();
        }, 800);
      },
    },
    {
      caption: "Drag it onto the bed, or tap the bed. Each piece you put down costs one move.",
      duration: 3600,
      render: filling(0, 2, 1200),
    },
    {
      caption: "Pick each spot with care: moving a piece again costs another move.",
      duration: 3600,
      render: filling(2, 4, 1200),
    },
    {
      caption: "No gaps left: one move per piece is a Purrfect.",
      render: (stage) => void scene(stage, filled(answer.length), `${board.par} moves · Purrfect in ${board.par}`),
    },
  ],
};
