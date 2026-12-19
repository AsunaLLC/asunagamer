import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/price-check.json";
import { parsePuzzle, type Puzzle } from "./content";
import { summarize } from "./logic";

const levels: Puzzle[] = playtest.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels[0]!;
const prices = P.items.map((i) => i.cents);
/** Every guess off by `off` (0.1 is 10% too high). */
const off = (o: number) => summarize(prices.map((p) => Math.round(p * (1 + o))), prices);

describeLadder("Price Check", () => ({
  blank: [off(1), off(-0.6), summarize(prices.map(() => 1), prices)],
  // Any price from 25 cents to $25, log-uniform.
  chance: botRuns(600, (r) => {
    const puzzle = levels[Math.floor(r() * levels.length)]!;
    const actual = puzzle.items.map((i) => i.cents);
    return summarize(actual.map(() => Math.round(25 * 100 ** r())), actual);
  }),
  scrape: [off(0.4), off(-0.45)],
  solid: [off(0.15), off(-0.05)],
  perfect: off(0),
  steps: [off(0.8), off(0.5), off(0.4), off(0.2), off(0.15), off(0.1), off(0.05), off(0)],
}));
