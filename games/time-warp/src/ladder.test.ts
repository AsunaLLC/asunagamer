import { expect, it } from "vitest";
import { botRuns, CHANCE_MISSED_SHARE, describeLadder } from "@purrhaps/play/testing";
import { NEAR_MISS_SCORE, orderResult } from "./logic";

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

/**
 * Documented exception (owner-approved, Time Warp only): two milestones still swapped after
 * both submissions, 6 of 8 in the right spot, scores 30 (Cleared) instead of 0. The arrow reader
 * below, who knows no dates, lands there 9.0% of the time and sorts it 4.1% (40,000 runs), so it
 * is Knocked off 86.9% of the time, under the shared 90% (CHANCE_MISSED_SHARE). Other games keep 90%.
 */
const EXCEPTION = {
  missedShare: 0.85,
  why: "Time Warp's near miss: 6 of 8 in the right spot after both submissions scores 30",
};

it("the near-miss exception is measured: an arrow reader nears it ~9%, sorts it ~4%", () => {
  const runs = botRuns(40_000, arrowReader);
  const near = runs.filter((r) => r.score === NEAR_MISS_SCORE).length / runs.length;
  const solved = runs.filter((r) => r.score > NEAR_MISS_SCORE).length / runs.length;
  const missed = runs.filter((r) => r.outcome === "lost").length / runs.length;
  console.log(`arrow reader, 40,000 runs: near miss ${(near * 100).toFixed(1)}%, sorted ${(solved * 100).toFixed(1)}%, Knocked off ${(missed * 100).toFixed(1)}%`);
  expect(near).toBeGreaterThan(0.07);
  expect(near).toBeLessThan(0.12);
  expect(solved).toBeLessThan(0.06);
  expect(missed).toBeLessThan(CHANCE_MISSED_SHARE);
  expect(missed).toBeGreaterThanOrEqual(EXCEPTION.missedShare);
});

const reversed = [7, 6, 5, 4, 3, 2, 1, 0];

describeLadder("Time Warp", () => ({
  // Two wrong submissions with fewer than 6 in the right spot.
  blank: [orderResult([reversed, reversed]), orderResult([[1, 0, 2, 3, 4, 5, 6, 7], [0, 1, 2, 3, 4, 6, 7, 5]])],
  chance: botRuns(500, arrowReader),
  chanceException: EXCEPTION,
  // The narrowest successes: a near miss, and sorting it on the second after a far-off first.
  scrape: [orderResult([reversed, [0, 1, 2, 3, 4, 5, 7, 6]]), two(reversed)],
  solid: two([1, 0, 2, 4, 3, 5, 6, 7]),
  perfect: orderResult([SORTED]),
  steps: [
    orderResult([reversed, reversed]),
    orderResult([reversed, [0, 1, 2, 3, 4, 5, 7, 6]]),
    two(reversed), two([2, 1, 0, 4, 3, 5, 6, 7]), two([1, 0, 2, 4, 3, 5, 6, 7]), two([0, 1, 2, 3, 4, 5, 7, 6]), orderResult([SORTED]),
  ],
}));
