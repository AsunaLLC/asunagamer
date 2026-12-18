import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { PASS_OUT_OF_PLACE } from "./logic";
import { outcomeOf } from "./score";

const lock = (order: number[]) => outcomeOf(order, PASS_OUT_OF_PLACE);
const shuffled = (r: () => number) => {
  const a = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

describeLadder("Ranked", () => ({
  blank: [lock([7, 6, 5, 4, 3, 2, 1, 0]), lock([2, 1, 0, 4, 3, 5, 6, 7])],
  // Locking in a random order.
  chance: botRuns(500, (r) => lock(shuffled(r))),
  scrape: lock([1, 0, 2, 4, 3, 5, 6, 7]),
  solid: lock([0, 1, 2, 3, 4, 5, 7, 6]),
  perfect: lock([0, 1, 2, 3, 4, 5, 6, 7]),
  steps: [lock([4, 3, 2, 1, 0, 5, 6, 7]), lock([2, 1, 0, 4, 3, 5, 6, 7]), lock([1, 0, 2, 4, 3, 5, 6, 7]), lock([0, 1, 2, 3, 4, 5, 7, 6]), lock([0, 1, 2, 3, 4, 5, 6, 7])],
}));
