import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { ITEMS, pounce, REGIONS, resultOf, truthOf } from "./logic";
import { SAMPLE as P } from "./sample";

const truth = P.items.map(truthOf);
/** Flip `bits` placements: one loop each on the first `bits` things (then a second loop, and so on). */
const withSlips = (slips: number) =>
  truth.map((t, k) => {
    let x = t;
    for (let r = 0; r < 3; r++) if (r * ITEMS + k < slips) x ^= 1 << r;
    return x;
  });
const check = (placement: number[]) => resultOf(pounce({ pounces: [] }, P, 1, placement), P, 1)!;

describeLadder("Purrlap", () => ({
  blank: [check(withSlips(24)), check(withSlips(9))],
  // Every thing in a random region.
  chance: botRuns(500, (r) => check(Array.from({ length: ITEMS }, () => Math.floor(r() * REGIONS)))),
  scrape: [check(withSlips(7)), check(withSlips(6))],
  solid: [check(withSlips(3)), check(withSlips(2))],
  perfect: check(truth),
  steps: Array.from({ length: 25 }, (_, i) => check(withSlips(24 - i))),
}));
