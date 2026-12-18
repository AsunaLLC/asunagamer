/** Synthetic puzzles for the difficulty simulation (never shipped: real puzzles come from the payload). */
import { CARD_COUNT, type Puzzle, puzzleProblem, SHOWN_COUNT } from "./logic";
import type { Rand } from "./sim";

export function generate(r: Rand, spread = 12): Puzzle {
  for (;;) {
    const values = Array.from({ length: CARD_COUNT }, () => Math.round(40 * Math.exp(r() * Math.log(spread))));
    const shown: number[] = [];
    while (shown.length < SHOWN_COUNT) {
      const i = Math.floor(r() * CARD_COUNT);
      if (!shown.includes(i)) shown.push(i);
    }
    let stack = 0;
    while ((stack & 0xff) === 0 || popcount(stack) < 2 || popcount(stack) > 5) stack = Math.floor(r() * 255) + 1;
    const sum = values.reduce((s, v, i) => s + (stack & (1 << i) ? v : 0), 0);
    const target = Math.round(sum * (1 + (r() - 0.5) * 0.03));
    const puzzle: Puzzle = {
      prompt: "Match the target.",
      unit: "m",
      target: { label: "Target", detail: "height", value: target, source: "sim" },
      cards: values.map((value, i) => ({ label: `Card ${i + 1}`, detail: "height", value, source: "sim", shown: shown.includes(i) })),
    };
    if (puzzleProblem(puzzle) === null) return puzzle;
  }
}

function popcount(n: number): number {
  let c = 0;
  for (; n; n &= n - 1) c++;
  return c;
}
