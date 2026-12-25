/** The how-to-play walkthrough, drawn with the game's own counter (not today's bowls). */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import type { Levels, Move } from "./logic";
import { pour } from "./solver";
import { createCounter, type Counter, targetCard } from "./view";

const SIZES = [3, 7, 10];
const TARGET = 1;
const MOVES: Move[] = [
  { from: "jug", to: 1 },
  { from: 1, to: 0 },
  { from: 0, to: "sink" },
  { from: 1, to: 0 },
];

const states: Levels[] = [[0, 0, 0]];
for (const m of MOVES) states.push(pour(SIZES, states.at(-1)!, m)!);

function sceneOf(stage: HTMLElement, levels: Levels): Counter {
  const wrap = stage.appendChild(el("div", "demo"));
  wrap.appendChild(targetCard(TARGET));
  const c = createCounter(SIZES, false);
  wrap.appendChild(c.node);
  c.set(levels, { target: TARGET, animate: false });
  return c;
}

/** Show move `k`: the source and destination light up, then the milk moves. */
function step(k: number) {
  return (stage: HTMLElement) => {
    const c = sceneOf(stage, states[k]!);
    const m = MOVES[k]!;
    const from = m.from === "jug" ? c.jug : c.bowls[m.from]!.button;
    const to = m.to === "sink" ? c.sink : c.bowls[m.to]!.button;
    from.classList.add("demo-from");
    to.classList.add("demo-to");
    setTimeout(() => {
      if (!c.node.isConnected) return;
      c.set(states[k + 1]!, { target: TARGET });
    }, 900);
  };
}

export const INTRO: IntroOptions = {
  title: "Milk Measure",
  tagline: "Mewtex wants an exact amount of milk and gave you the wrong-sized bowls. Pour your way there.",
  rules: [
    "Fill a bowl, empty one, or pour one bowl into another until it's full or empty.",
    "Get exactly the target amount into one bowl.",
    "Take as many moves as you need: every solve scores, and fewer moves score more.",
  ],
  demo: [
    {
      caption: "Bowls of 3, 7 and 10. Mewtex wants exactly 1 in a bowl.",
      render: (stage) => void sceneOf(stage, states[0]!),
    },
    { caption: "Drag or tap the jug, then a bowl, to fill it.", duration: 2600, render: step(0) },
    { caption: "Drag a bowl onto another to pour until one is full or empty.", duration: 2600, render: step(1) },
    { caption: "Drag a bowl onto the sink to empty it.", duration: 2600, render: step(2) },
    { caption: "Pour again: only 1 is left in B. Measured!", duration: 3000, render: step(3) },
    {
      caption: "Every fill, empty or pour is a move. The fewest is Purrfect, and more moves still score.",
      render: (stage) => void sceneOf(stage, states[4]!),
    },
  ],
};
