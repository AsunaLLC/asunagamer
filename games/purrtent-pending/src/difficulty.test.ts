/**
 * Difficulty simulation (see the purrhaps-game-generation skill,
 * references/depth-and-difficulty.md). Bots play the real rules from logic.ts
 * against today's payload and 50 generated puzzles, and the test asserts the
 * targets so a rules change can't quietly make the game trivial or impossible.
 *
 * The core mechanic is reading the drawings. Bots model how many of the five
 * a player recognizes, then how well they reason from the "N of 5" counts.
 */
import { describe, expect, it } from "vitest";
// The first day Mewtex scheduled this game on (content/daily/ holds days of three puzzles).
const content = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles).find((p) => p.game === "purrtent-pending")!;
import pkg from "../package.json";
import { answersOf, cardsOf, DRAWING_COUNT, type Filing, isValidPuzzle, matchCount, type Puzzle, resultOf, type State, statusOf } from "./logic";

const MAX_TRIES = pkg.purrhaps.maxTries;
const RUNS_PER_PUZZLE = 4;
/** Easiest drawing first: what a player is likeliest to recognize. */
const EASE = ["mousetrap", "spring", "straw", "mouse", "barcode"];
const DECOY_POOL = ["Dartboard", "Tape measure", "Vinyl record", "Garden hose", "Stapler", "Paper clip", "Accordion", "Egg beater"];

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
const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;
function shuffle<T>(xs: readonly T[], r: Rand): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function puzzles(): Puzzle[] {
  const today = content.puzzle as Puzzle;
  const r = rng(1);
  const out = [today];
  while (out.length < 51) {
    out.push({ ...today, drawings: shuffle(today.drawings, r), decoys: shuffle(DECOY_POOL, r).slice(0, today.decoys.length) });
  }
  return out;
}

function permutations(items: readonly string[], k: number): string[][] {
  if (k === 0) return [[]];
  return items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)], k - 1).map((p) => [x, ...p]));
}

/** Indices of the drawings a bot that recognizes the `known` easiest drawings can read. */
const knownSlots = (p: Puzzle, known: number) =>
  p.drawings.flatMap((d, i) => (EASE.indexOf(d.image) < known ? [i] : []));

/** Every possible truth that agrees with what the bot knows and every count it has seen. */
function consistent(all: string[][], p: Puzzle, state: State, known: number[], counts: number[]): string[][] {
  const answers = answersOf(p);
  return all.filter(
    (t) => known.every((i) => t[i] === answers[i]) && state.filings.every((f, n) => matchCount(f, t) === counts[n]),
  );
}

type Bot = (p: Puzzle, state: State, r: Rand, all: string[][], counts: number[]) => Filing;

/** Random: any legal filing, every time. */
const randomBot: Bot = (p, _s, r) => shuffle(cardsOf(p), r).slice(0, DRAWING_COUNT);

/** Naive: recognizes the three easy drawings, guesses the rest afresh each time, never reasons from counts. */
const naiveBot: Bot = (p, _s, r) => {
  const answers = answersOf(p);
  const known = knownSlots(p, 3);
  const spare = shuffle(cardsOf(p).filter((c) => !known.some((i) => answers[i] === c)), r);
  return answers.map((a, i) => (known.includes(i) ? a : spare.pop()!));
};

/** Reasons perfectly from counts; `known` is how many drawings it can read. */
const deducer =
  (known: number): Bot =>
  (p, state, r, all, counts) =>
    pick(consistent(all, p, state, knownSlots(p, known), counts), r);

interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

function play(p: Puzzle, bot: Bot, r: Rand, all: string[][]): Run {
  const state: State = { filings: [] };
  const counts: number[] = [];
  const answers = answersOf(p);
  while (statusOf(state, p, MAX_TRIES) === "playing") {
    const f = bot(p, state, r, all, counts);
    state.filings.push(f);
    counts.push(matchCount(f, answers));
  }
  const result = resultOf(state, p, MAX_TRIES)!;
  return { won: result.outcome === "won", tries: result.tries, score: result.score, perfect: result.perfect };
}

function simulate(bot: Bot, seed: number) {
  const r = rng(seed);
  const runs: Run[] = [];
  for (const p of puzzles()) {
    const all = permutations(cardsOf(p), DRAWING_COUNT);
    for (let n = 0; n < RUNS_PER_PUZZLE; n++) runs.push(play(p, bot, r, all));
  }
  const tier = (x: Run) =>
    !x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    medianTries: median(runs.filter((x) => x.won).map((x) => x.tries).concat(runs.some((x) => x.won) ? [] : [MAX_TRIES])),
    medianScore: median(runs.map((x) => x.score)),
    tiers,
  };
}

describe(`difficulty with ${MAX_TRIES} filings`, () => {
  it("runs on today's payload", () => expect(isValidPuzzle(content.puzzle)).toBe(true));

  const random = simulate(randomBot, 11);
  const naive = simulate(naiveBot, 12);
  // Mechanic-skipper: never reads a drawing, reasons perfectly from the counts.
  const skipper = simulate(deducer(0), 13);
  const typical = simulate(deducer(3), 14);
  // Strong: reads every drawing but the hardest one, reasons perfectly.
  const strong = simulate(deducer(4), 15);
  const expert = simulate(deducer(5), 16);
  console.table(
    Object.fromEntries(
      Object.entries({ random, naive, skipper, typical, strong, expert }).map(([k, v]) => [k, { ...v, tiers: JSON.stringify(v.tiers) }]),
    ),
  );

  it("random play rarely wins", () => expect(random.winRate).toBeLessThanOrEqual(0.05));
  it("guessing without reasoning often fails", () => expect(naive.winRate).toBeLessThanOrEqual(0.4));
  it("reading the drawings is necessary", () => expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25));
  it("a strong player wins with paws to spare", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.99);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(expert.tiers.purrfect).toBeGreaterThan(0);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([naive, typical, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
