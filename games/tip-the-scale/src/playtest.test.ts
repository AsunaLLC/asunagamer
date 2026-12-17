/**
 * Playtest levels (content/playtest/tip-the-scale.json): each must be a valid,
 * unused puzzle, and bots must find them fair and increasingly hard.
 * Numbers are recorded in PLAYTEST.md; this keeps them honest.
 */
import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import { type Action, isValidWeighing, markAnswer, MAX_WEIGHT, type Puzzle, resultOf, SHAPE_COUNT, type State, weigh } from "./logic";

const MAX_TRIES = 10;
const DEMO_WEIGHTS = "3,1,4,6,2"; // the how-to-play demo in demo.ts

type Level = { name: string; puzzle: unknown };
const file = Object.values(
  import.meta.glob<{ game: string; levels: Level[] }>("../../../content/playtest/tip-the-scale.json", { eager: true, import: "default" }),
)[0]!;
const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "tip-the-scale").map((p) => contentKeys(parsePuzzle(p.puzzle)).answer));

describe("playtest levels", () => {
  it("are three Tip the Scale levels", () => {
    expect(file.game).toBe("tip-the-scale");
    expect(file.levels).toHaveLength(3);
  });

  it.each(file.levels.map((l) => [l.name, l] as const))("%s passes puzzle validation", (_, level) => {
    expect(() => parsePuzzle(level.puzzle)).not.toThrow();
  });

  it("never reuse a queued answer, the demo or each other", () => {
    const answers = file.levels.map((l) => contentKeys(parsePuzzle(l.puzzle)).answer);
    expect(new Set(answers).size).toBe(answers.length);
    for (const a of answers) {
      expect(queued).not.toContain(a);
      expect(a).not.toBe(DEMO_WEIGHTS);
    }
  });
});

// ---------------------------------------------------------------- bot sims

const ALL: number[][] = [];
(function gen(prefix: number[]) {
  if (prefix.length === SHAPE_COUNT) return void ALL.push(prefix);
  for (let w = 1; w <= MAX_WEIGHT; w++) if (!prefix.includes(w)) gen([...prefix, w]);
})([]);

const WEIGHINGS: Action[] = [];
for (let code = 0; code < 3 ** SHAPE_COUNT; code++) {
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0, c = code; i < SHAPE_COUNT; i++, c = Math.floor(c / 3)) {
    if (c % 3 === 1) left.push(i);
    if (c % 3 === 2) right.push(i);
  }
  // Skip mirror images: they tell you the same thing.
  if (isValidWeighing(left, right) && Math.min(...left) < Math.min(...right)) WEIGHINGS.push({ kind: "weigh", left, right });
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const seen = (a: Action, w: number[]) => (a.kind === "weigh" ? weigh(w, a.left, a.right) : markAnswer(a.weights, w).join());

function split(a: Action, cands: number[][]): number[] {
  const counts = new Map<string, number>();
  for (const c of cands) counts.set(seen(a, c), (counts.get(seen(a, c)) ?? 0) + 1);
  return [...counts.values()];
}

function bestWeighing(cands: number[][], cost: (sizes: number[]) => number): Action {
  let best = WEIGHINGS[0]!;
  let bestCost = Infinity;
  for (const a of WEIGHINGS) {
    const c = cost(split(a, cands));
    if (c < bestCost) [best, bestCost] = [a, c];
  }
  return best;
}

type Bot = (cands: number[][], r: () => number) => Action;
const anyOf = (cands: number[][], r: () => number): Action => ({ kind: "answer", weights: cands[Math.floor(r() * cands.length)]! });

const BOTS: Record<string, Bot> = {
  /** Any legal move. */
  random: (_, r) => {
    if (r() < 0.5) return WEIGHINGS[Math.floor(r() * WEIGHINGS.length)]!;
    const pool = [1, 2, 3, 4, 5, 6];
    return { kind: "answer", weights: Array.from({ length: SHAPE_COUNT }, () => pool.splice(Math.floor(r() * pool.length), 1)[0]!) };
  },
  /** A careful person: the weighing that splits what's left best on average, then answers once two or fewer remain. */
  careful: (cands, r) => (cands.length <= 2 ? anyOf(cands, r) : bestWeighing(cands, (s) => s.reduce((sum, n) => sum + n * n, 0))),
  /** Strong: minimax weighings until only one assignment is left. */
  strong: (cands) => (cands.length === 1 ? anyOf(cands, () => 0) : bestWeighing(cands, (s) => Math.max(...s))),
};

function play(puzzle: Puzzle, bot: Bot, seed: number) {
  const r = rng(seed);
  const state: State = { actions: [] };
  let cands = ALL;
  for (;;) {
    const action = bot(cands, r);
    state.actions.push(action);
    const result = resultOf(state, puzzle, MAX_TRIES);
    if (result) return result;
    cands = cands.filter((c) => seen(action, c) === seen(action, puzzle.weights));
  }
}

function sim(puzzle: Puzzle, bot: Bot, runs: number) {
  const results = Array.from({ length: runs }, (_, i) => play(puzzle, bot, i * 7919 + 1));
  const wins = results.filter((x) => x.outcome === "won");
  return { winRate: wins.length / runs, meanTries: results.reduce((s, x) => s + x.tries, 0) / runs, worstTries: Math.max(...results.map((x) => x.tries)) };
}

describe("playtest level difficulty", () => {
  const levels = file.levels.map((l) => {
    const puzzle = parsePuzzle(l.puzzle);
    return {
      name: l.name,
      random: sim(puzzle, BOTS.random!, 300),
      careful: sim(puzzle, BOTS.careful!, 8),
      strong: sim(puzzle, BOTS.strong!, 1),
    };
  });

  it.each(levels.map((l) => [l.name, l] as const))("%s: random play rarely wins", (_, l) => {
    expect(l.random.winRate).toBeLessThanOrEqual(0.05);
  });

  it.each(levels.map((l) => [l.name, l] as const))("%s: a strong weigher wins with two lives to spare", (_, l) => {
    expect(l.strong.winRate).toBe(1);
    expect(MAX_TRIES - l.strong.worstTries).toBeGreaterThanOrEqual(2);
    expect(l.careful.winRate).toBe(1);
  });

  it("get harder in order", () => {
    const careful = levels.map((l) => l.careful.meanTries);
    const strong = levels.map((l) => l.strong.meanTries);
    for (let i = 1; i < levels.length; i++) {
      expect(careful[i]).toBeGreaterThan(careful[i - 1]!);
      expect(strong[i]).toBeGreaterThanOrEqual(strong[i - 1]!);
    }
  });
});
