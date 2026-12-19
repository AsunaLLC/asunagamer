/** The how-to-play walkthrough, drawn with the game's own pieces and its own made-up language. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { DEMO_PUZZLE as P } from "./demo-puzzle";
import { catTokens, english } from "./language";
import { catLine, exampleCard, mark, pointsChip, tileFace } from "./view";

const EXAMPLES = [P.examples[1]!, P.examples[2]!];
const TARGET = P.targets[0]!;
const ANSWER = catTokens(P.grammar, TARGET);

function examples(lit: string | null, tapped?: string): HTMLElement {
  const list = el("ol", "example-list demo-examples");
  for (const s of EXAMPLES) list.appendChild(exampleCard(P, s));
  if (lit) for (const node of list.querySelectorAll<HTMLElement>(`[data-tile="${lit}"]`)) node.classList.add("lit");
  if (tapped) list.querySelector<HTMLElement>(`[data-tile="${tapped}"]`)?.classList.add("kit-tap");
  return list;
}

function target(tiles: readonly string[], opts: { marks?: boolean[]; points?: number; en?: string; num?: number } = {}): HTMLElement {
  const card = el("div", `target demo-target${opts.marks?.at(-1) ? " solved" : ""}`);
  const head = card.appendChild(el("div", "target-head"));
  head.appendChild(el("span", "target-num", String(opts.num ?? 1)));
  head.appendChild(el("p", "en-line target-en", opts.en ?? english(P, TARGET)));
  if (opts.points !== undefined) head.appendChild(pointsChip(opts.points));
  const line = card.appendChild(el("div", opts.marks?.at(-1) ? "done-line" : "build"));
  if (opts.marks?.at(-1)) line.appendChild(catLine(tiles));
  else {
    for (const t of tiles) line.appendChild(el("span", "slot")).appendChild(tileFace(t));
    line.appendChild(el("span", "end demo-drop", tiles.length ? "" : "Drag tiles here"));
  }
  if (opts.marks?.length) {
    const hist = card.appendChild(el("div", "target-foot")).appendChild(el("span", "history"));
    for (const m of opts.marks) hist.appendChild(mark(m));
  }
  return card;
}

export const INTRO: IntroOptions = {
  title: "Mewlingual",
  tagline: "Mewtex made up a language. Work out its grammar from a few translated lines, then translate four new ones.",
  rules: [
    "Read Mewtex's lines in its language. Tap a word or ending to light it up everywhere.",
    "Under each English line, drag tiles into order (or tap a tile, then a spot). Endings stick to the word before them.",
    "Check marks each line right or wrong. Every line gets three checks.",
    "Right on check 1, 2 or 3 scores 3, 2 or 1 points. Get one line right to clear it (random tiles never do); 12 points is Purrfect.",
  ],
  demo: [
    {
      caption: "Mewtex made up a language. Every line comes with its English.",
      duration: 3600,
      render(stage) {
        stage.appendChild(examples(null)).classList.add("kit-pop");
      },
    },
    {
      caption: "Tap a word to light it up. purr turns up exactly where \"cat\" does.",
      duration: 3800,
      render(stage) {
        stage.appendChild(examples("purr", "purr"));
      },
    },
    {
      caption: "Endings matter: -zi turns up wherever there are more than one.",
      duration: 3800,
      render(stage) {
        stage.appendChild(examples("-zi", "-zi"));
      },
    },
    {
      caption: "Now translate. Drag tiles into the line under the English, in order.",
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(target(ANSWER.slice(0, 3)));
        const rack = col.appendChild(el("div", "rack demo-rack"));
        for (const t of ["baps", "grum", "nib", "-ko", "-pa", "-se"]) rack.appendChild(tileFace(t, t === "-ko" ? "demo-dragging" : ""));
      },
    },
    {
      caption: "Check marks each whole line right or wrong, never which tile. Wrong? Fix it and check again.",
      duration: 4200,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(target(ANSWER, { marks: [false, true], points: 2 })).classList.add("kit-pop");
      },
    },
    {
      caption: "Right on check 1 is 3 points, check 2 is 2, check 3 is 1. One right line clears it.",
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col demo-center"));
        const row = col.appendChild(el("div", "demo-row"));
        for (const [p, m] of [[3, [true]], [2, [false, true]], [1, [false, false, true]]] as const) {
          const cell = row.appendChild(el("div", "demo-score kit-pop"));
          const hist = cell.appendChild(el("span", "history"));
          for (const x of m) hist.appendChild(mark(x));
          cell.appendChild(pointsChip(p));
        }
        const lives = createLives(3);
        lives.update(3);
        col.appendChild(lives.node);
      },
    },
  ],
};
