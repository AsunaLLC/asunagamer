/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Each item has three yes/no facts. A bot knows each fact with some chance;
 * what it doesn't know it guesses. Bots:
 *
 * - random: random regions, ignores the loop counts.
 * - reasoner: knows nothing, but plays the loop counts perfectly (every pounce
 *   is consistent with all counts so far). Shows facts matter.
 * - knower: knows 75% of the facts, ignores the counts (re-guesses the rest).
 *   Shows the counts matter.
 * - typical: knows 75% of the facts and keeps every pounce consistent with the counts.
 * - expert: knows 95% of the facts and uses the counts.
 */
import { describe, expect, it } from "vitest";
import { DEMO, errors, ITEMS, type Puzzle, pounce, resultOf, RINGS, type State, statusOf } from "./logic";
import { SAMPLE } from "./sample";

const MAX_TRIES = 4; // keep in step with package.json purrhaps.maxTries
const RUNS = 120;

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "purrlap")
  .map((p) => p.puzzle as Puzzle);

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;

/** Random facts for generated puzzles (labels don't matter to a bot). */
function generated(n: number): Puzzle[] {
  const r = rng(99);
  const out: Puzzle[] = [];
  while (out.length < n) {
    const items = Array.from({ length: ITEMS }, (_, i) => ({ label: `Thing ${i}`, in: [r() < 0.45, r() < 0.45, r() < 0.45] as [boolean, boolean, boolean] }));
    const p: Puzzle = { rings: ["A", "B", "C"], items, source: "generated" };
    const ok = [0, 1, 2].every((k) => items.some((i) => i.in[k]) && items.some((i) => !i.in[k])) && new Set(items.map((i) => i.in.join())).size >= 4;
    if (ok) out.push(p);
  }
  return out;
}

/** A bot: what it knows (null = unsure) and whether it reasons from the counts. */
function play(p: Puzzle, know: number, reasons: boolean, seed: number) {
  const r = rng(seed);
  const known: (boolean | null)[][] = p.items.map((it) => it.in.map((b) => (r() < know ? b : null)));
  // Per loop, every 8-bit pattern of who's inside it that the bot still believes possible.
  const patterns = Array.from({ length: RINGS }, (_, k) =>
    [...Array(1 << ITEMS).keys()].filter((bits) => known.every((kn, i) => kn[k] === null || kn[k] === (((bits >> i) & 1) === 1))),
  );
  let state: State = { pounces: [] };
  for (let guard = 0; guard < 40 && statusOf(state, p, MAX_TRIES) === "playing"; guard++) {
    const choice = patterns.map((ps) => ps[Math.floor(r() * ps.length)]!);
    const placement = Array.from({ length: ITEMS }, (_, i) => choice.reduce((m, bits, k) => m | (((bits >> i) & 1) << k), 0));
    const next = pounce(state, p, MAX_TRIES, placement);
    if (next === state) continue; // a repeat: try another
    state = next;
    if (reasons) {
      const e = errors(placement, p);
      patterns.forEach((ps, k) => {
        const mine = choice[k]!;
        const keep = ps.filter((bits) => {
          let diff = bits ^ mine;
          let n = 0;
          while (diff) {
            n += diff & 1;
            diff >>= 1;
          }
          return n === e[k];
        });
        patterns[k] = keep;
      });
    }
  }
  return resultOf(state, p, MAX_TRIES)!;
}

const BOTS: Record<string, [number, boolean]> = {
  random: [0, false],
  reasoner: [0, true],
  knower: [0.75, false],
  typical: [0.75, true],
  expert: [0.95, true],
};

describe("difficulty", () => {
  const puzzles = [SAMPLE, DEMO, ...scheduled, ...generated(RUNS)];
  const table = Object.fromEntries(
    Object.entries(BOTS).map(([name, [know, reasons]]) => {
      const results = puzzles.flatMap((p, i) => [0, 1].map((k) => play(p, know, reasons, i * 2 + k + 1)));
      const pct = (n: number) => Math.round((n / results.length) * 1000) / 10;
      const won = results.filter((x) => x.outcome === "won");
      return [
        name,
        {
          win: pct(won.length),
          purrfect: pct(won.filter((x) => x.perfect).length),
          great: pct(won.filter((x) => !x.perfect && x.score! >= 80).length),
          good: pct(won.filter((x) => x.score! >= 60 && x.score! < 80).length),
          cleared: pct(won.filter((x) => x.score! < 60).length),
        },
      ];
    }),
  );
  console.table(table);

  it("random sorting rarely wins", () => expect(table.random!.win).toBeLessThanOrEqual(5));
  it("counts alone, with no facts, mostly fail", () => expect(table.reasoner!.win).toBeLessThanOrEqual(40));
  it("facts without reading the counts do clearly worse than both together", () =>
    expect(table.typical!.win - table.knower!.win).toBeGreaterThanOrEqual(25));
  it("an expert who reads the counts nearly always wins", () => expect(table.expert!.win).toBeGreaterThanOrEqual(95));
});
