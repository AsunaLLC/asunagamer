import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { emptyShelf, pounce, resultOf } from "./logic";

const MAX = 1;
const check = (shelf: number[]) => resultOf(pounce({ shelf: [...shelf], pounces: [] }, MAX), MAX);
const shuffled = (r: () => number) => {
  const a = [0, 1, 2, 3, 4, 5];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

describeLadder("Tabby of Contents", () => ({
  blank: [check([1, 0, 3, 2, 5, 4]), check([1, 0, 3, 2, 4, 5]), resultOf({ shelf: emptyShelf(), pounces: [] }, 0)],
  // Titles shuffled onto the cards at random.
  chance: botRuns(500, (r) => check(shuffled(r))),
  scrape: check([1, 2, 0, 3, 4, 5]),
  solid: check([1, 0, 2, 3, 4, 5]),
  perfect: check([0, 1, 2, 3, 4, 5]),
  steps: [check([1, 2, 0, 4, 5, 3]), check([1, 2, 0, 4, 3, 5]), check([1, 0, 3, 2, 4, 5]), check([1, 2, 0, 3, 4, 5]), check([1, 0, 2, 3, 4, 5]), check([0, 1, 2, 3, 4, 5])],
}));
