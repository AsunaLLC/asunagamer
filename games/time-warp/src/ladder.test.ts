import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { orderResult } from "./logic";

const N = 8;
const SORTED = [0, 1, 2, 3, 4, 5, 6, 7];
const two = (first: number[]) => orderResult([first, SORTED]);
const shuffle = (a: number[], r: () => number) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

/**
 * The chance bot knows no dates but reads every arrow: a random first order, then a random
 * second order that agrees with the arrows (each wrong row moves the way it points, right rows
 * stay). It sorts the timeline about 4% of the time.
 */
function arrowReader(r: () => number) {
  const first = shuffle([...SORTED], r);
  const allowed = SORTED.map((id) => {
    const at = first.indexOf(id);
    return SORTED.filter((s) => (at === id ? s === at : id < at ? s < at : s > at));
  });
  const ids = shuffle([...SORTED], r).sort((a, b) => allowed[a]!.length - allowed[b]!.length);
  const second: number[] = Array(N).fill(-1);
  const place = (k: number): boolean => {
    if (k === N) return true;
    const id = ids[k]!;
    for (const s of shuffle([...allowed[id]!], r)) {
      if (second[s] !== -1) continue;
      second[s] = id;
      if (place(k + 1)) return true;
      second[s] = -1;
    }
    return false;
  };
  place(0);
  return orderResult(first.every((id, i) => id === i) ? [first] : [first, second]);
}

describeLadder("Time Warp", () => ({
  blank: [orderResult([[7, 6, 5, 4, 3, 2, 1, 0], [7, 6, 5, 4, 3, 2, 1, 0]]), orderResult([[1, 0, 2, 3, 4, 5, 6, 7], [0, 1, 2, 3, 4, 5, 7, 6]])],
  chance: botRuns(500, arrowReader),
  scrape: two([7, 6, 5, 4, 3, 2, 1, 0]),
  solid: two([1, 0, 2, 4, 3, 5, 6, 7]),
  perfect: orderResult([SORTED]),
  steps: [two([7, 6, 5, 4, 3, 2, 1, 0]), two([2, 1, 0, 4, 3, 5, 6, 7]), two([1, 0, 2, 4, 3, 5, 6, 7]), two([0, 1, 2, 3, 4, 5, 7, 6]), orderResult([SORTED])],
}));
