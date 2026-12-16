/**
 * Difficulty simulation (purrhaps-game-generation skill, depth gate).
 *
 * Bots play the real rules from logic.ts on today's payload plus generated
 * puzzles (the same graphs with the answers reshuffled), and the test asserts
 * the targets in references/depth-and-difficulty.md. Kept committed so a rules
 * change (paws, the decoy, auto-matching) can't quietly make the game trivial.
 *
 * The core mechanic is reading the graphs. Bots differ in how much they read:
 * - random:  any legal pounce.
 * - naive:   knows the one most famous pair, then guesses any open graph with any open name.
 * - skipper: never reads a graph; works one graph at a time through the names still possible.
 * - reader:  reads shapes but not dates. It can tell which family a graph is
 *            (two death spikes, two yearly cycles, a film with a late start) but
 *            guesses within the family, where the decoy hides.
 * - strong:  reads shapes and dates, so it knows every answer.
 */
import { describe, expect, it } from "vitest";
import { applyPounce, canPounce, decoyOf, GRAPHS, LIVES, type Pounce, progressOf, type Puzzle, resultOf, SUBJECTS, type State } from "./logic";

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles.filter((p) => p.game === "wiki-pulse"));
const content = scheduled[0]!;

const PER_PUZZLE = 40;
const GENERATED = 60;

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
function shuffled<T>(xs: readonly T[], r: Rand): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

interface Case {
  puzzle: Puzzle;
  /** Graph families a shape reader can tell apart; the decoy hides in the last one. */
  families: number[][];
  /** The graph a naive player knows. */
  famous: number;
}

const today = content.puzzle as Puzzle;
// Launch puzzle: A Matthew Perry + C Elizabeth II (one giant death spike each),
// B Ramadan + D Daylight saving time (yearly), E Oppenheimer (+ Barbie, the decoy).
const TODAY: Case = { puzzle: today, families: [[0, 2], [1, 3], [4]], famous: 2 };

function cases(): Case[] {
  const r = rng(1);
  const out = [TODAY];
  while (out.length < GENERATED + 1) {
    const answers = shuffled([...Array(SUBJECTS).keys()], r).slice(0, GRAPHS);
    const graphs = today.graphs.map((g, i) => ({ ...g, subject: answers[i]! }));
    const order = shuffled([...Array(GRAPHS).keys()], r);
    out.push({
      puzzle: { ...today, graphs },
      families: [order.slice(0, 2), order.slice(2, 4), order.slice(4)],
      famous: pick(order, r),
    });
  }
  return out;
}

type Bot = (c: Case, state: State, r: Rand) => Pounce;

function legal(c: Case, state: State): Pounce[] {
  const p = progressOf(state, c.puzzle);
  const out: Pounce[] = [];
  for (let graph = 0; graph < GRAPHS; graph++) {
    for (let subject = 0; subject < SUBJECTS; subject++) if (canPounce(p, { graph, subject })) out.push({ graph, subject });
  }
  return out;
}

const answerOf = (c: Case, g: number) => c.puzzle.graphs[g]!.subject;
const openGraphs = (c: Case, state: State) => progressOf(state, c.puzzle).matched.flatMap((m, g) => (m === null ? [g] : []));

/** Work through one graph at a time, most constrained first, guessing among `allowed` names. */
function focused(c: Case, state: State, r: Rand, allowed: (g: number) => number[]): Pounce {
  const moves = legal(c, state);
  const options = (g: number) => {
    const fits = moves.filter((m) => m.graph === g).map((m) => m.subject);
    const narrowed = fits.filter((s) => allowed(g).includes(s));
    return narrowed.length ? narrowed : fits;
  };
  const g = [...openGraphs(c, state)].sort((a, b) => options(a).length - options(b).length)[0]!;
  return { graph: g, subject: pick(options(g), r) };
}

const randomBot: Bot = (c, state, r) => pick(legal(c, state), r);

const naiveBot: Bot = (c, state, r) => {
  if (openGraphs(c, state).includes(c.famous)) return { graph: c.famous, subject: answerOf(c, c.famous) };
  return pick(legal(c, state), r);
};

const skipperBot: Bot = (c, state, r) => focused(c, state, r, () => [...Array(SUBJECTS).keys()]);

const readerBot: Bot = (c, state, r) =>
  focused(c, state, r, (g) => {
    const family = c.families.find((f) => f.includes(g))!;
    const names = family.map((x) => answerOf(c, x));
    return family.length === 1 ? [...names, decoyOf(c.puzzle)] : names;
  });

const strongBot: Bot = (c, state) => {
  const g = openGraphs(c, state)[0]!;
  return { graph: g, subject: answerOf(c, g) };
};

interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

function play(c: Case, bot: Bot, r: Rand): Run {
  let state: State = { pounces: [] };
  while (progressOf(state, c.puzzle).status === "playing") state = applyPounce(state, c.puzzle, bot(c, state, r)) ?? state;
  const result = resultOf(progressOf(state, c.puzzle))!;
  return { won: result.outcome === "won", tries: result.tries, score: result.score, perfect: result.perfect };
}

const tier = (x: Run) =>
  !x.won ? "missed" : x.perfect || x.score === 100 ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";

function simulate(bot: Bot, seed: number, only?: Case[]) {
  const r = rng(seed);
  const runs = (only ?? cases()).flatMap((c) => Array.from({ length: PER_PUZZLE }, () => play(c, bot, r)));
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    perfectRate: runs.filter((x) => x.perfect).length / runs.length,
    medianTries: median(runs.map((x) => x.tries)),
    medianScore: median(runs.map((x) => x.score)),
    tiers,
  };
}

describe("difficulty", () => {
  const random = simulate(randomBot, 11);
  const naive = simulate(naiveBot, 12);
  const skipper = simulate(skipperBot, 13);
  const reader = simulate(readerBot, 14);
  const strong = simulate(strongBot, 15);
  const readerToday = simulate(readerBot, 16, [TODAY]);
  if (process.env.SIM_TABLE) console.table({ random, naive, skipper, reader, strong, readerToday });

  it("random play rarely wins", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.05);
  });

  it("the naive heuristic often fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
    expect(naive.medianScore).toBeLessThan(60);
  });

  it("reading the graphs is necessary (skipping it is clearly worse)", () => {
    expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
    expect(reader.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
  });

  it("a strong player wins with paws to spare", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.99);
    expect(LIVES - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.perfectRate).toBeGreaterThan(0);
  });

  it("knowing the dates matters on top of reading the shapes, so perfect scores stay rare", () => {
    expect(reader.perfectRate).toBeLessThan(0.25);
    expect(readerToday.winRate).toBeGreaterThan(0.75);
  });

  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, reader, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
    expect(Object.keys(reader.tiers).length).toBeGreaterThanOrEqual(3);
  });
});
