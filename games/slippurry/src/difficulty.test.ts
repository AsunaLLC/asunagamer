/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots play the real rules on today's room plus generated ones:
 *
 * - random: random cushions, random dashes.
 * - naive: random cushions; dashes onto a bowl when it can, otherwise at random.
 * - skipper: never plans cushions (random spots each run), then dashes perfectly
 *   for the cushions it has. Shows that placing cushions is the puzzle.
 * - strong: the solver; par in the first run.
 *
 * The game has no limit on runs or dashes; a bot calls the cat back after
 * `budget` dashes and gives up after RUNS_EACH runs, so the wins show how hard
 * a room is to solve in a few goes.
 */
import { ladderTier } from "@purrhaps/play/grade";
import { describe, expect, it } from "vitest";
import { generate, type Rand, rng } from "./generate";
import {
  activeRun,
  type Board,
  boardOf,
  canCushion,
  CELLS,
  dash,
  dashProblem,
  DIRS,
  type Dir,
  freeTiles,
  giveUp,
  isValidPuzzle,
  type Puzzle,
  quit,
  replay,
  resultOf,
  shortest,
  SIZE,
  type State,
  statusOf,
} from "./logic";

const pick = <T,>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;
const RUNS_EACH = 3;
const RUNS = 50;

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "slippurry")
  .map((p) => p.puzzle as Puzzle);

type Bot = (board: Board, state: State, r: Rand) => { cushions?: number[]; dir: Dir };

/** Random spots that leave the cat a way out. */
function randomCushions(board: Board, r: Rand): number[] {
  for (;;) {
    const placed = freeTiles(board).sort(() => r() - 0.5).slice(0, board.cushions);
    if (legal(board, { runs: [], draft: placed }).length) return placed;
  }
}

const legal = (board: Board, state: State) => DIRS.filter((d) => !dashProblem(state, board, d));

const randomBot: Bot = (board, state, r) => {
  const run = activeRun(state, board);
  const cushions = run ? run.cushions : randomCushions(board, r);
  return { cushions, dir: pick(legal(board, run ? state : { ...state, draft: cushions }), r) };
};

const naiveBot: Bot = (board, state, r) => {
  const run = activeRun(state, board);
  const cushions = run ? run.cushions : randomCushions(board, r);
  const probe: State = run ? state : { ...state, draft: cushions };
  const options = legal(board, probe);
  const { pos, eaten } = run ? replay(board, run.cushions, run.dashes) : { pos: board.cat, eaten: new Set<number>() };
  const hungry = options.filter((d) => {
    const after = dash(probe, board, d);
    const r2 = after.runs.at(-1)!;
    const end = replay(board, r2.cushions, r2.dashes);
    return end.eaten.size > eaten.size && end.pos !== pos;
  });
  return { cushions, dir: pick(hungry.length ? hungry : options, r) };
};

/** Plays the rest of a run perfectly, whatever cushions it has. */
function perfectFrom(cushions: () => number[]): Bot {
  let plan: Dir[] = [];
  return (board, state, r) => {
    const run = activeRun(state, board);
    if (!run) {
      const placed = cushions();
      plan = shortest(board, placed, board.budget) ?? [];
      const options = legal(board, { ...state, draft: placed });
      return { cushions: placed, dir: plan.shift() ?? pick(options, r) };
    }
    const options = legal(board, state);
    return { dir: plan.shift() ?? pick(options, r) };
  };
}

function play(puzzle: Puzzle, makeBot: (board: Board, r: Rand) => Bot, seed: number) {
  const board = boardOf(puzzle);
  const r = rng(seed);
  const bot = makeBot(board, r);
  let state: State = { runs: [], draft: [] };
  while (statusOf(state, board) === "playing") {
    const running = activeRun(state, board);
    if (running && running.dashes.length >= board.budget) {
      state = quit(state, board);
      continue;
    }
    if (!running && state.runs.length >= RUNS_EACH) break;
    const move = bot(board, state, r);
    if (!running && move.cushions) {
      expect(move.cushions.every((c) => canCushion(board, c))).toBe(true);
      state = { ...state, draft: move.cushions };
    }
    const next = dash(state, board, move.dir);
    expect(next).not.toBe(state);
    state = next;
  }
  return resultOf(giveUp(state, board), board)!;
}

/** Tiles right next to a bowl: a cushion there can stop the cat on it. The obvious human idea. */
function besideBowls(board: Board): number[] {
  const out = new Set<number>();
  for (const b of board.bowls) {
    const r0 = Math.floor(b / SIZE);
    const c0 = b % SIZE;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const r1 = r0 + dr;
      const c1 = c0 + dc;
      if (r1 >= 0 && c1 >= 0 && r1 < SIZE && c1 < SIZE && canCushion(board, r1 * SIZE + c1)) out.add(r1 * SIZE + c1);
    }
  }
  return [...out];
}

/** Tries `tries` placements beside bowls in its head and keeps the best it finds. */
function thinker(board: Board, r: Rand, tries: number): () => number[] {
  return () => {
    const spots = besideBowls(board);
    let best: number[] = randomCushions(board, r);
    let bestLen = shortest(board, best, board.budget)?.length ?? Infinity;
    for (let i = 0; i < tries; i++) {
      const placed = [...spots].sort(() => r() - 0.5).slice(0, board.cushions);
      const len = shortest(board, placed, board.budget)?.length ?? Infinity;
      if (len < bestLen) [best, bestLen] = [placed, len];
    }
    return best;
  };
}

const BOTS: Record<string, (board: Board, r: Rand) => Bot> = {
  random: () => randomBot,
  naive: () => naiveBot,
  skipper: (board, r) => perfectFrom(() => randomCushions(board, r)),
  hunch: (board, r) => perfectFrom(thinker(board, r, 1)),
  careful: (board, r) => perfectFrom(thinker(board, r, 6)),
  strong: (board) => perfectFrom(() => board.solution.cushions),
};

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

describe("difficulty", () => {
  const puzzles = [...scheduled, ...generate(RUNS)];
  const table = Object.fromEntries(
    Object.entries(BOTS).map(([name, bot]) => {
      const results = puzzles.map((p, i) => play(p, bot, i + 7));
      const wins = results.filter((x) => x.outcome === "won");
      return [
        name,
        {
          win: Math.round((wins.length / results.length) * 1000) / 10,
          perfect: Math.round((results.filter((x) => x.perfect).length / results.length) * 1000) / 10,
          goodPlus: Math.round((results.filter((x) => x.score! >= 60).length / results.length) * 1000) / 10,
          tiers: (["purrfect", "great", "good", "cleared", "missed"] as const).map((t) => results.filter((x) => ladderTier({ outcome: x.outcome, score: x.score!, perfect: x.perfect === true }) === t).length).join("/"),
          medianScore: median(results.map((x) => x.score!)),
        },
      ];
    }),
  );
  console.table(table);
  const pars = puzzles.map((p) => boardOf(p).par);
  console.log(`par: min ${Math.min(...pars)}, median ${median(pars)}, max ${Math.max(...pars)}`);

  it("random play rarely wins in a few runs, and is almost never Good", () => {
    expect(table.random!.win).toBeLessThanOrEqual(5);
    expect(table.random!.goodPlus).toBeLessThanOrEqual(5);
  });
  it("naive play often fails", () => expect(table.naive!.win).toBeLessThanOrEqual(40));
  it("skipping the cushion plan does much worse than planning", () =>
    expect(table.strong!.win - table.skipper!.win).toBeGreaterThanOrEqual(25));
  it("the solver always wins, purrfectly", () => {
    expect(table.strong!.win).toBe(100);
    expect(table.strong!.perfect).toBe(100);
  });
});
