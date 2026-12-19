/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots play the real rules on today's case plus generated ones:
 *
 * - random: accuses a random culprit and random liars, no sniffing.
 * - naive: reasons perfectly from the statements but never sniffs; accuses
 *   one of the answers that fit.
 * - sniffer: sniffs clues in order as far as the cap allows, then reasons
 *   perfectly. Sniffs are capped at par + 1, so it can never sniff everything.
 * - hunch (the typical player): sniffs random clues until one answer fits or
 *   the sniffs run out, then accuses. It reasons perfectly, so it overstates
 *   a real player; the gate still keeps its Purrfects rare.
 * - strong: sniffs the clue that splits the answers best each time.
 */
import { describe, expect, it } from "vitest";
import { generate, type Rand, rng } from "./generate";
import { SAMPLE } from "./sample";
import { accuse, type Answer, DEMO, knownClues, type Puzzle, resultOf, sniff, sniffProblem, type State, statusOf, worldsFitting } from "./logic";

const MAX_TRIES = 6; // keep in step with package.json purrhaps.maxTries
const RUNS = 60;

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "purrjury")
  .map((p) => p.puzzle as Puzzle);

const pick = <T,>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;
type Move = { sniff: number } | { accuse: Answer };
type Bot = (p: Puzzle, s: State, r: Rand) => Move;

const open = (p: Puzzle, s: State) => worldsFitting(p, knownClues(p, s.sniffs));
const canSniff = (p: Puzzle, s: State) => p.clues.map((_, i) => i).filter((c) => !sniffProblem(s, p, MAX_TRIES, c));

const BOTS: Record<string, Bot> = {
  random: (p, _s, r) => ({ accuse: { culprit: Math.floor(r() * p.cats.length), liars: Math.floor(r() * (1 << p.cats.length)) } }),
  naive: (p, s, r) => ({ accuse: pick(open(p, s), r) }),
  sniffer: (p, s, r) => {
    const c = canSniff(p, s);
    return c.length ? { sniff: c[0]! } : { accuse: pick(open(p, s), r) };
  },
  hunch: (p, s, r) => {
    const w = open(p, s);
    const c = canSniff(p, s);
    return w.length > 1 && c.length ? { sniff: pick(c, r) } : { accuse: pick(w, r) };
  },
  strong: (p, s, r) => {
    const w = open(p, s);
    const c = canSniff(p, s);
    if (w.length <= 1 || !c.length) return { accuse: pick(w, r) };
    const worst = (clue: number) =>
      Math.max(...[true, false].map((v) => worldsFitting(p, new Map(knownClues(p, s.sniffs)).set(clue, v)).length));
    return { sniff: c.reduce((a, b) => (worst(b) < worst(a) ? b : a)) };
  },
};

function play(p: Puzzle, bot: Bot, seed: number) {
  const r = rng(seed);
  let s: State = { sniffs: [], accusation: null };
  for (let guard = 0; guard < 20 && statusOf(s, p) === "playing"; guard++) {
    const m = bot(p, s, r);
    s = "sniff" in m ? sniff(s, p, MAX_TRIES, m.sniff) : accuse(s, p, m.accuse);
  }
  return resultOf(s, p, MAX_TRIES)!;
}

describe("difficulty", () => {
  // Scheduled cases go last, so adding one never reshuffles the bot seeds of the generated ones.
  const puzzles = [SAMPLE, ...generate(RUNS, 3), ...scheduled];
  const table = Object.fromEntries(
    Object.entries(BOTS).map(([name, bot]) => {
      const results = puzzles.flatMap((p, i) => [0, 1, 2].map((k) => play(p, bot, i * 3 + k + 1)));
      const pct = (n: number) => Math.round((n / results.length) * 1000) / 10;
      const won = results.filter((x) => x.outcome === "won");
      return [
        name,
        {
          win: pct(won.length),
          /** The culprit and every liar right. */
          right: pct(won.filter((x) => x.score! >= 60).length),
          purrfect: pct(won.filter((x) => x.perfect).length),
          great: pct(won.filter((x) => !x.perfect && x.score! >= 80).length),
          good: pct(won.filter((x) => x.score! >= 60 && x.score! < 80).length),
          cleared: pct(won.filter((x) => x.score! < 60).length),
        },
      ];
    }),
  );
  console.table(table);

  it("random verdicts are Knocked off at least 90% of the time", () => expect(table.random!.win).toBeLessThanOrEqual(10));
  // One cat misjudged with the right culprit clears it, so these count verdicts fully right.
  it("guessing from the statements alone is mostly wrong", () => expect(table.naive!.right).toBeLessThanOrEqual(40));
  it("sniffing in order can't brute-force the case", () => expect(table.sniffer!.right).toBeLessThanOrEqual(90));
  it("sniffing without a plan rarely gets Purrfect", () => expect(table.hunch!.purrfect).toBeLessThanOrEqual(45));
  it("sniffing without a plan is sometimes wrong", () => expect(table.hunch!.right).toBeLessThanOrEqual(88));
  it("the strong player always wins purrfectly", () => expect(table.strong!.purrfect).toBe(100));
  it("the demo case is consistent", () => expect(worldsFitting(DEMO, knownClues(DEMO, [0, 1, 2]))).toHaveLength(1));
});
