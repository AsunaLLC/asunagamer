/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots play the real rules on generated stacks of 6 to 9 boxes plus the level
 * library and any scheduled days:
 *
 * - random: taps any box but the top one.
 * - naive: "bring the biggest down": flip the biggest unsorted box to the top,
 *   then down into place. Never looks ahead; it is the mechanic-skipping habit.
 * - greedy: looks one flip ahead and takes the flip that leaves the fewest
 *   mismatched neighbours (ties at random), falling back to biggest-down when
 *   flips run short.
 * - careful: the same, two flips ahead.
 * - strong: the solver (par).
 *
 * The game has no limit on flips; a bot that isn't done in `cap` (2n) gives up.
 */
import { ladderTier } from "@purrhaps/play/grade";
import { describe, expect, it } from "vitest";
import { parsePuzzle } from "./content";
import { generate, type Rand, rng } from "./generate";
import { type Board, boardOf, flip, gaps, giveUp, naiveFlips, type Puzzle, resultOf, type Result, solve, stackAfter, type State, statusOf, tap } from "./logic";

type Bot = (stack: number[], board: Board, state: State, r: Rand) => number;

const randomBot: Bot = (stack, _b, _s, r) => 1 + Math.floor(r() * (stack.length - 1));
const naiveBot: Bot = (stack) => naiveFlips(stack)[0]!;

/** The fewest gaps reachable in `depth` flips from `stack`. */
function look(stack: number[], depth: number): number {
  const g = gaps(stack);
  if (depth === 0 || g === 0) return g;
  let best = Infinity;
  for (let k = 1; k < stack.length; k++) best = Math.min(best, look(flip(stack, k), depth - 1));
  return best;
}
const lookahead =
  (depth: number): Bot =>
  (stack, board, state, r) => {
    const left = board.cap - state.flips.length;
    if (naiveFlips(stack).length >= left - 1) return naiveBot(stack, board, state, r);
    let best = Infinity;
    let picks: number[] = [];
    for (let k = 1; k < stack.length; k++) {
      const after = flip(stack, k);
      const score = depth === 1 ? gaps(after) : Math.min(gaps(after), look(after, depth - 1) + 0.5);
      if (score < best) [best, picks] = [score, [k]];
      else if (score === best) picks.push(k);
    }
    return picks[Math.floor(r() * picks.length)]!;
  };
const strongBot: Bot = (stack) => solve(stack)[0]!;

function play(board: Board, bot: Bot, r: Rand): Result {
  let state: State = { flips: [] };
  while (statusOf(state, board) === "playing" && state.flips.length < board.cap) state = tap(state, board, bot(stackAfter(board.puzzle, state.flips), board, state, r));
  return resultOf(giveUp(state, board), board)!;
}

const levels = Object.values(
  import.meta.glob<{ levels: { puzzle: unknown }[] }>("../../../content/levels/flip-stack.json", { eager: true, import: "default" }),
).flatMap((f) => f.levels.map((l) => parsePuzzle(l.puzzle)));
const days = Object.values(import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }))
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "flip-stack")
  .map((p) => parsePuzzle(p.puzzle));
const PUZZLES: Puzzle[] = [...generate(10, 6, 11), ...generate(10, 7, 12), ...generate(10, 8, 13), ...generate(10, 9, 14), ...levels, ...days];
const BOARDS = PUZZLES.map(boardOf);

type Tally = Record<ReturnType<typeof ladderTier>, number>;
function tally(bot: Bot, runsPer: number, seed: number): { tiers: Tally; avg: number } {
  const tiers: Tally = { missed: 0, cleared: 0, good: 0, great: 0, purrfect: 0 };
  const r = rng(seed);
  let sum = 0;
  for (const board of BOARDS)
    for (let i = 0; i < runsPer; i++) {
      const res = play(board, bot, r);
      tiers[ladderTier(res)]++;
      sum += res.score;
    }
  const total = BOARDS.length * runsPer;
  for (const k of Object.keys(tiers) as (keyof Tally)[]) tiers[k] = Math.round((1000 * tiers[k]) / total) / 10;
  return { tiers, avg: Math.round(sum / total) };
}

describe("Purrflip difficulty", () => {
  const random = tally(randomBot, 25, 1);
  const naive = tally(naiveBot, 1, 2);
  const greedy = tally(lookahead(1), 10, 3);
  const careful = tally(lookahead(2), 4, 4);
  const strong = tally(strongBot, 1, 5);
  it("reports the numbers", () => {
    console.log(JSON.stringify({ boards: BOARDS.length, random, naive, greedy, careful, strong }, null, 1));
  });
  it("random tapping rarely sorts a stack in twice its boxes", () => {
    expect(random.tiers.missed).toBeGreaterThanOrEqual(90);
  });
  it("biggest-down always solves it but is never Purrfect", () => {
    expect(naive.tiers.missed).toBe(0);
    expect(naive.tiers.purrfect).toBe(0);
  });
  it("looking ahead beats the habit, and looking further beats it more", () => {
    expect(greedy.avg).toBeGreaterThan(naive.avg);
    expect(careful.avg).toBeGreaterThan(greedy.avg);
  });
  it("only the full plan is reliably Purrfect", () => {
    expect(strong.tiers.purrfect).toBe(100);
    expect(careful.tiers.purrfect).toBeLessThan(60);
  });
});
