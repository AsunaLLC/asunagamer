/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots play the real rules on today's fort plus generated ones:
 *
 * - random: builds random forts that fit the free views, ignoring all feedback.
 * - skipper: never peeks; keeps building forts that fit the views (the
 *   "guess and check" strategy). Shows peeks are worth their paw.
 * - typical: lights a random line that's still in doubt until two forts are
 *   left, then builds one of them. It tracks every fort perfectly, which no
 *   person can, so it overstates a real player.
 * - strong: picks each move (peek or build) to make the worst case smallest.
 */
import { describe, expect, it } from "vitest";
import { generate, type Rand, rng } from "./generate";
import { apply, type Board, boardOf, LINES, lineCells, type Move, peekProblem, type Puzzle, remaining, resultOf, type State, statusOf } from "./logic";

const MAX_TRIES = 5; // keep in step with package.json purrhaps.maxTries
const RUNS = 60;

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "purrojection")
  .map((p) => p.puzzle as Puzzle);

const pick = <T,>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;
type Bot = (board: Board, state: State, r: Rand) => Move;

const left = (board: Board, state: State) => remaining(board.candidates, state.moves, board.heights);
const tried = (state: State, f: number[]) => state.moves.some((m) => "build" in m && m.build.every((h, i) => h === f[i]));

const randomBot: Bot = (board, state, r) => ({ build: pick(board.candidates.filter((f) => !tried(state, f)), r) });

const skipper: Bot = (board, state, r) => ({ build: pick(left(board, state), r) });

const typical: Bot = (board, state, r) => {
  const set = left(board, state);
  if (set.length <= 2) return { build: pick(set, r) };
  const doubtful = [...Array(LINES).keys()].filter((l) => new Set(set.map((f) => lineCells(l).map((c) => f[c]).join(""))).size > 1);
  return { peek: pick(doubtful, r) };
};

const strong: Bot = (board, state) => {
  const set = left(board, state);
  if (set.length === 1) return { build: set[0]! };
  const stacks = board.heights.filter((h) => h > 0).length;
  const worst = (by: (f: number[]) => number, build?: number[]) => {
    const sizes = new Map<number, number>();
    for (const f of set) sizes.set(by(f), (sizes.get(by(f)) ?? 0) + 1);
    return Math.max(...[...sizes].map(([k, n]) => (build && k === stacks ? 0 : n)));
  };
  let best: { move: Move; score: number } | null = null;
  for (let l = 0; l < LINES; l++) {
    if (peekProblem(state, board, MAX_TRIES, l)) continue;
    const key = new Map<string, number>();
    const score = worst((f) => {
      const k = lineCells(l).map((c) => f[c]).join("");
      if (!key.has(k)) key.set(k, key.size);
      return key.get(k)!;
    });
    if (!best || score < best.score) best = { move: { peek: l }, score };
  }
  for (const b of set) {
    const score = worst((f) => (f === b ? stacks : 0), b) - 0.5; // a build might just be right
    if (!best || score < best.score) best = { move: { build: b }, score };
  }
  return best!.move;
};

function play(p: Puzzle, bot: Bot, seed: number) {
  const board = boardOf(p);
  const r = rng(seed);
  let state: State = { moves: [] };
  for (let guard = 0; guard < 50 && statusOf(state, board, MAX_TRIES) === "playing"; guard++) {
    const next = apply(state, board, MAX_TRIES, bot(board, state, r));
    expect(next).not.toBe(state);
    state = next;
  }
  return resultOf(state, board, MAX_TRIES)!;
}

const BOTS: Record<string, Bot> = { random: randomBot, skipper, typical, strong };

describe("difficulty", () => {
  const puzzles = [...scheduled, ...generate(RUNS, 11)];
  const table = Object.fromEntries(
    Object.entries(BOTS).map(([name, bot]) => {
      const results = puzzles.flatMap((p, i) => [0, 1, 2].map((k) => play(p, bot, i * 3 + k)));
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
  const pars = puzzles.map((p) => boardOf(p).par);
  console.log(`par: ${[2, 3, 4].map((n) => `${n}: ${pars.filter((x) => x === n).length}`).join(", ")}`);

  it("random builds rarely win", () => expect(table.random!.win).toBeLessThanOrEqual(10));
  it("guess-and-check without peeking does clearly worse than the strong player", () =>
    expect(table.strong!.purrfect - table.skipper!.purrfect).toBeGreaterThanOrEqual(25));
  it("the strong player nearly always wins", () => expect(table.strong!.win).toBeGreaterThanOrEqual(95));
  it("lamps lit at random (with perfect elimination) make par 40-70% of the time", () => {
    expect(table.typical!.purrfect).toBeGreaterThanOrEqual(40);
    expect(table.typical!.purrfect).toBeLessThanOrEqual(70);
  });
});
