/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots play the real rules on today's route plus generated ones. Each bot
 * draws a route chosen at random from those that fit the clues it uses:
 *
 * - random: ignores every clue.
 * - naive: keeps to the lit tiles, ignores dark ones.
 * - skipper: uses only the most recent try's clues (doesn't combine tries,
 *   which is the inference the game is about).
 * - strong: uses every clue.
 */
import { describe, expect, it } from "vitest";
import { type Board, boardOf, cell, MAX_LENGTH, MIN_LENGTH, MIN_TURNS, type Puzzle, resultOf, SIZE, type State, statusOf, turns } from "./logic";
import { routesMatching } from "./solver";

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles).find((p) => p.game === "catwalk")!;

const MAX_TRIES = 5; // keep in step with package.json purrhaps.maxTries
const RUNS = 60;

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

const allRoutes = new Map<string, number[][]>();
function everyRoute(board: Board): number[][] {
  const key = `${board.start}-${board.end}-${board.length}`;
  if (!allRoutes.has(key)) allRoutes.set(key, routesMatching(board));
  return allRoutes.get(key)!;
}

/** Today's payload plus generated routes, as a generator would make them. */
function puzzles(count: number): Puzzle[] {
  const r = rng(1);
  const out: Puzzle[] = [scheduled.puzzle as Puzzle];
  while (out.length < count) {
    const start = cell(Math.floor(r() * SIZE), 0);
    const end = cell(Math.floor(r() * SIZE), SIZE - 1);
    const steps = Math.abs(Math.floor(start / SIZE) - Math.floor(end / SIZE)) + SIZE - 1;
    const lengths = [];
    for (let l = MIN_LENGTH; l <= MAX_LENGTH; l++) if ((l - 1 - steps) % 2 === 0) lengths.push(l);
    const length = pick(lengths, r);
    const options = everyRoute({ start, end, length } as Board).filter((x) => turns(x) >= MIN_TURNS);
    if (!options.length) continue;
    out.push({ route: pick(options, r).map((c) => [Math.floor(c / SIZE), c % SIZE]) });
  }
  return out;
}

type Bot = (board: Board, state: State, r: Rand) => number[];

const clues = (board: Board, guesses: number[][]) => {
  const known = new Map<number, boolean>();
  for (const g of guesses) for (const c of g) known.set(c, board.onRoute.has(c));
  return known;
};
const drawFrom = (board: Board, known: Map<number, boolean>, r: Rand) =>
  known.size ? pick(routesMatching({ ...board, known }), r) : pick(everyRoute(board), r);

const randomBot: Bot = (board, _s, r) => pick(everyRoute(board), r);
const naiveBot: Bot = (board, s, r) => drawFrom(board, new Map([...clues(board, s.guesses)].filter(([, on]) => on)), r);
const skipperBot: Bot = (board, s, r) => drawFrom(board, clues(board, s.guesses.slice(-1)), r);
const strongBot: Bot = (board, s, r) => drawFrom(board, clues(board, s.guesses), r);

function simulate(bot: Bot, seed: number) {
  const r = rng(seed);
  const runs = puzzles(RUNS).map((p) => {
    const board = boardOf(p);
    const state: State = { guesses: [] };
    while (statusOf(state, board, MAX_TRIES) === "playing") state.guesses.push(bot(board, state, r));
    const res = resultOf(state, board, MAX_TRIES)!;
    return { won: res.outcome === "won", tries: res.tries, score: res.score ?? 0 };
  });
  const wins = runs.filter((x) => x.won).map((x) => x.tries).sort((a, b) => a - b);
  const tiers: Record<string, number> = {};
  for (const x of runs) {
    const t = !x.won ? "missed" : x.score === 100 ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
    tiers[t] = (tiers[t] ?? 0) + 1;
  }
  return { winRate: wins.length / runs.length, medianTries: wins[Math.floor(wins.length / 2)] ?? Infinity, tiers };
}

describe("difficulty", { timeout: 120_000 }, () => {
  const random = simulate(randomBot, 11);
  const naive = simulate(naiveBot, 12);
  const skipper = simulate(skipperBot, 13);
  const strong = simulate(strongBot, 14);
  console.table({ random, naive, skipper, strong });

  it("random play rarely wins", () => expect(random.winRate).toBeLessThanOrEqual(0.05));
  it("ignoring dark tiles often fails", () => expect(naive.winRate).toBeLessThanOrEqual(0.4));
  it("combining clues across tries is necessary", () => {
    const muchLessWins = strong.winRate - skipper.winRate >= 0.25;
    const muchSlower = skipper.medianTries - strong.medianTries >= 2;
    expect(muchLessWins || muchSlower).toBe(true);
  });
  it("a strong player wins with lives to spare", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.99);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
