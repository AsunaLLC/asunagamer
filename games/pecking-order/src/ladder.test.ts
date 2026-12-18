import { seededShuffle } from "@purrhaps/play/shuffle";
import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/pecking-order.json";
import { parsePuzzle } from "./content";
import { NEAR_MIN_ITEMS, type Puzzle, resultOf, solution } from "./logic";

const MAX = 3;
const levels: Puzzle[] = playtest.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels.find((l) => l.items.length >= NEAR_MIN_ITEMS)!;
const right = solution(P);
/** The answer with the items at slots `a` and `b` swapped: two out of place. */
const swapped = (a: number, b: number) => right.map((x, i) => (i === a ? right[b]! : i === b ? right[a]! : x));
const reversed = [...right].reverse();
const play = (...guesses: number[][]) => resultOf({ guesses: guesses.slice(0, MAX) }, P, MAX);

describeLadder("Pecking Order", () => ({
  blank: play(reversed, reversed, reversed),
  // A random order every time.
  chance: botRuns(400, (r) => {
    const p = levels[Math.floor(r() * levels.length)]!;
    const order = () => seededShuffle(p.items.map((_, i) => i), Math.floor(r() * 2 ** 31));
    return resultOf({ guesses: [order(), order(), order()] }, p, MAX);
  }),
  scrape: play(reversed, reversed, swapped(0, 1)),
  solid: play(reversed, right),
  perfect: play(right),
  steps: [play(reversed, reversed, reversed), play(reversed, reversed, swapped(0, 1)), play(reversed, reversed, right), play(reversed, right), play(right)],
}));
