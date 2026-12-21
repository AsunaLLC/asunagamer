/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Word ladders are content-bound, like Common Thread: the clues decide it.
 * These bots check that the clues and the ladder are both needed:
 *
 * - random: jumbles the fur ball's letters into guesses.
 * - clueless: knows every word in the lexicon fixture but ignores the clues; it
 *   does use the ladder (the rung with fewest options first). The game itself
 *   refuses, for free, words that don't fit a solved neighbour, so every bot gets
 *   that much of the ladder.
 * - typical: understands each clue 60% of the time and uses the ladder.
 * - strong: understands every clue.
 */
import { describe, expect, it } from "vitest";
import lexicon from "./fixtures/lexicon.json";
import { DEMO, fromPool, pounce, pounceProblem, type Puzzle, resultOf, type State, statusOf } from "./logic";
import { SAMPLE } from "./sample";

const MAX_TRIES = 4; // keep in step with package.json purrhaps.maxTries
const RUNS = 400;

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "shedding-season")
  .map((p) => p.puzzle as Puzzle);
const levels = Object.values(
  import.meta.glob<{ levels: { name: string; puzzle: Puzzle }[] }>("../../../content/levels/shedding-season.json", { eager: true, import: "default" }),
).flatMap((f) => f.levels);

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
const pick = <T,>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;

/**
 * Sim data for days still private: the content repo's sim/shedding-season.json (content/sim/ here)
 * adds the words a day's fur ball makes, keeping future answers out of the public fixture.
 */
const PRIVATE = Object.values(
  import.meta.glob<{ lexicon?: string[] }>("../../../content/sim/shedding-season.json", { eager: true, import: "default" }),
)[0];
const LEXICON = [...(lexicon as string[]), ...(PRIVATE?.lexicon ?? [])];

/** Words a guesser could try on rung i right now. */
function candidates(state: State, p: Puzzle, i: number): string[] {
  const words = LEXICON.filter((w) => w.length === p.rungs[i]!.word.length && fromPool(w, p.rungs[0]!.word));
  if (!words.includes(p.rungs[i]!.word)) words.push(p.rungs[i]!.word);
  return words.filter((w) => pounceProblem(state, p, MAX_TRIES, i, w) === null);
}

type Bot = (state: State, p: Puzzle, r: Rand, knows: boolean[]) => [number, string];

function guesser(): Bot {
  return (state, p, r, knows) => {
    const open = p.rungs.map((_, i) => i).filter((i) => !state.pounces.some(([j, w]) => j === i && w === p.rungs[i]!.word));
    const known = open.find((i) => knows[i]);
    if (known !== undefined) return [known, p.rungs[known]!.word];
    const options = open.map((i) => [i, candidates(state, p, i)] as const);
    const best = options.reduce((a, b) => (b[1].length < a[1].length ? b : a));
    return [best[0], pick(best[1], r)];
  };
}

const randomBot: Bot = (state, p, r) => {
  const open = p.rungs.map((_, i) => i).filter((i) => !state.pounces.some(([j, w]) => j === i && w === p.rungs[i]!.word));
  const i = pick(open, r);
  for (;;) {
    const letters = [...p.rungs[0]!.word].sort(() => r() - 0.5).slice(0, p.rungs[i]!.word.length).join("");
    if (!pounceProblem(state, p, MAX_TRIES, i, letters)) return [i, letters];
  }
};

const BOTS: Record<string, { bot: Bot; understands: number }> = {
  random: { bot: randomBot, understands: 0 },
  clueless: { bot: guesser(), understands: 0 },
  typical: { bot: guesser(), understands: 0.6 },
  strong: { bot: guesser(), understands: 1 },
};

function play(p: Puzzle, name: string, seed: number) {
  const { bot, understands } = BOTS[name]!;
  const r = rng(seed);
  const knows = p.rungs.map(() => r() < understands);
  let state: State = { pounces: [] };
  for (let guard = 0; guard < 100 && statusOf(state, p, MAX_TRIES) === "playing"; guard++) {
    const [i, w] = bot(state, p, r, knows);
    const next = pounce(state, p, MAX_TRIES, i, w);
    expect(next).not.toBe(state);
    state = next;
  }
  return resultOf(state, p, MAX_TRIES)!;
}

function stats(puzzles: Puzzle[], name: string, seed = 0) {
  const results = puzzles.flatMap((p, k) => Array.from({ length: RUNS }, (_, i) => play(p, name, seed + k * 10_000 + i)));
  const pct = (n: number) => Math.round((n / results.length) * 1000) / 10;
  return {
    win: pct(results.filter((x) => x.outcome === "won").length),
    /** Every rung solved (any rung solved already clears it). */
    full: pct(results.filter((x) => x.scoreLabel!.startsWith("Solved")).length),
    purrfect: pct(results.filter((x) => x.perfect).length),
    great: pct(results.filter((x) => x.outcome === "won" && x.score! >= 80 && !x.perfect).length),
    good: pct(results.filter((x) => x.outcome === "won" && x.score! >= 60 && x.score! < 80).length),
  };
}

describe("difficulty", () => {
  const puzzles = [SAMPLE, DEMO, ...scheduled, ...levels.map((l) => l.puzzle)];
  const table = Object.fromEntries(Object.keys(BOTS).map((name) => [name, stats(puzzles, name)]));
  console.table(table);

  it("random letters are Knocked off at least 90% of the time", () => expect(table.random!.win).toBeLessThanOrEqual(10));
  // Any rung solved clears it, so a word-hunter who ignores the clues scrapes a clear.
  it("ignoring the clues rarely solves the whole ladder", () => expect(table.clueless!.full).toBeLessThanOrEqual(40));
  it("a typical solver's results spread across the tiers", () => {
    const t = table.typical!;
    expect([t.purrfect, t.great, t.good].filter((x) => x >= 5).length).toBeGreaterThanOrEqual(3);
    expect(t.full).toBeLessThan(90);
  });
  it("understanding every clue always wins without a slip", () => expect(table.strong!.purrfect).toBe(100));

  describe("levels", () => {
    const perLevel = levels.map((l, k) => ({ name: l.name, clueless: stats([l.puzzle], "clueless", 900_000 + k * 10_000).full, ...stats([l.puzzle], "typical", 500_000 + k * 10_000) }));
    console.table(perLevel);

    it("there are at least three", () => expect(levels.length).toBeGreaterThanOrEqual(3));
    it("get harder for a typical solver, easiest first", () => {
      for (let i = 1; i < perLevel.length; i++) expect(perLevel[i]!.full).toBeLessThanOrEqual(perLevel[i - 1]!.full);
    });
    it("each still needs the clues", () => perLevel.forEach((l) => expect(l.clueless).toBeLessThanOrEqual(50)));
  });
});
