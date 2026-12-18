/**
 * Difficulty simulation (purrhaps-game-generation skill, depth gate).
 *
 * Bots play the real rules from logic.ts on today's payload plus generated
 * puzzles (the same graphs with the answers reshuffled), and the test asserts
 * the targets in references/depth-and-difficulty.md for a points game (pass
 * bar 7 of 10 points). Kept committed so a rules change (tries per graph, the
 * decoy, shown answers, answering in order) can't quietly make it trivial.
 *
 * Graphs are five questions answered in order (A, then B, ...), each with its
 * own two tries, so every bot answers the current graph and always reaches E. The core mechanic is reading the graphs; bots
 * differ in how much they read:
 * - random:  any legal answer.
 * - naive:   knows the one most famous pair, then guesses any name still possible.
 * - skipper: never reads a graph; guesses among the names still possible.
 * - reader:  reads shapes but not dates. It can tell which family a graph is
 *            (two death spikes, two yearly cycles, a film with a late start) but
 *            guesses within the family, where the decoy hides.
 * - player:  a typical player (levels): knows the dates of the
 *            subjects most people can place, reads shapes for the rest, and
 *            never guesses a name it knows belongs to a later graph.
 * - strong:  reads shapes and dates, so it knows every answer.
 *
 * Families, the decoy's family and what a typical player knows are judgement
 * calls written per puzzle below; games/wiki-pulse/LEVELS.md explains them.
 */
import { describe, expect, it } from "vitest";
import levelFile from "../../../content/levels/wiki-pulse.json";
import { type Answer, applyAnswer, canAnswer, currentGraph, decoyOf, fitsFor, GRAPHS, MAX_ANSWERS, MAX_POINTS, pointsOf, progressOf, type Puzzle, resultOf, SUBJECTS, type State } from "./logic";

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
  /** Graph families a shape reader can tell apart. */
  families: number[][];
  /** Index into `families` of the one the decoy hides in. */
  decoyFamily: number;
  /** The graph a naive player knows. */
  famous: number;
  /** Graphs a typical player can date, so knows outright. */
  familiar: number[];
}

const today = content.puzzle as Puzzle;
// Launch puzzle: A Matthew Perry + C Elizabeth II (one giant death spike each),
// B Ramadan + D Daylight saving time (yearly), E Oppenheimer (+ Barbie, the decoy).
const TODAY: Case = { puzzle: today, families: [[0, 2], [1, 3], [4]], decoyFamily: 2, famous: 2, familiar: [2] };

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
      decoyFamily: 2,
      famous: pick(order, r),
      familiar: [],
    });
  }
  return out;
}

type Bot = (c: Case, state: State, r: Rand) => Answer;

function legal(c: Case, state: State): Answer[] {
  const p = progressOf(state, c.puzzle);
  const out: Answer[] = [];
  for (let graph = 0; graph < GRAPHS; graph++) {
    for (let subject = 0; subject < SUBJECTS; subject++) if (canAnswer(p, { graph, subject })) out.push({ graph, subject });
  }
  return out;
}

const answerOf = (c: Case, g: number) => c.puzzle.graphs[g]!.subject;
const current = (c: Case, state: State) => currentGraph(progressOf(state, c.puzzle))!;

/** Answer the current graph, guessing among `allowed` names when any still fit, else any name that fits. */
function guess(c: Case, state: State, r: Rand, allowed: number[]): Answer {
  const g = current(c, state);
  const fits = fitsFor(progressOf(state, c.puzzle), g);
  const narrowed = fits.filter((s) => allowed.includes(s));
  return { graph: g, subject: pick(narrowed.length ? narrowed : fits, r) };
}

const ALL = [...Array(SUBJECTS).keys()];

const randomBot: Bot = (c, state, r) => pick(legal(c, state), r);

const naiveBot: Bot = (c, state, r) => {
  const g = current(c, state);
  return g === c.famous ? { graph: g, subject: answerOf(c, g) } : guess(c, state, r, ALL);
};

const skipperBot: Bot = (c, state, r) => guess(c, state, r, ALL);

function familyNames(c: Case, g: number): number[] {
  const k = c.families.findIndex((f) => f.includes(g));
  const names = c.families[k]!.map((x) => answerOf(c, x));
  return k === c.decoyFamily ? [...names, decoyOf(c.puzzle)] : names;
}

const readerBot: Bot = (c, state, r) => guess(c, state, r, familyNames(c, current(c, state)));

const playerBot: Bot = (c, state, r) => {
  const g = current(c, state);
  if (c.familiar.includes(g)) return { graph: g, subject: answerOf(c, g) };
  const knownElsewhere = c.familiar.filter((x) => x !== g).map((x) => answerOf(c, x));
  return guess(c, state, r, familyNames(c, g).filter((s) => !knownElsewhere.includes(s)));
};

const strongBot: Bot = (c, state) => {
  const g = current(c, state);
  return { graph: g, subject: answerOf(c, g) };
};

interface Run {
  won: boolean;
  tries: number;
  score: number;
  points: number;
  perfect: boolean;
}

function play(c: Case, bot: Bot, r: Rand): Run {
  let state: State = { pounces: [] };
  while (progressOf(state, c.puzzle).status === "playing") state = applyAnswer(state, c.puzzle, bot(c, state, r)) ?? state;
  const result = resultOf(progressOf(state, c.puzzle))!;
  return { won: result.outcome === "won", tries: result.tries, score: result.score, points: pointsOf(progressOf(state, c.puzzle)), perfect: result.perfect };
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
    meanScore: runs.reduce((sum, x) => sum + x.score, 0) / runs.length,
    /** Share of runs scoring at least k points, for k = 0..10 (what each pass bar would let through). */
    atLeast: Array.from({ length: MAX_POINTS + 1 }, (_, k) => Math.round((runs.filter((x) => x.points >= k).length / runs.length) * 1000) / 10),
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
  if (process.env.SIM_TABLE) {
    const all = { random, naive, skipper, reader, strong, readerToday };
    console.table(Object.fromEntries(Object.entries(all).map(([k, x]) => [k, { win: x.winRate, perfect: x.perfectRate, med: x.medianScore, "pts>=k (k=3..9)": x.atLeast.slice(3, 10).join(" ") }])));
  }

  it("random play rarely reaches the pass bar", () => {
    // Points game: at most 10% (references/depth-and-difficulty.md). Exactly 8.3% for every puzzle.
    expect(random.winRate).toBeLessThanOrEqual(0.1);
  });

  it("the naive heuristic often fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
    expect(naive.medianScore).toBeLessThan(60);
  });

  it("reading the graphs is necessary (skipping it is clearly worse)", () => {
    expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
    expect(reader.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
  });

  it("a strong player wins Purrfect, one answer per graph", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.99);
    expect(MAX_ANSWERS - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.perfectRate).toBeGreaterThan(0);
  });

  it("knowing the dates matters on top of reading the shapes, so perfect scores stay rare", () => {
    expect(reader.perfectRate).toBeLessThan(0.25);
    expect(readerToday.winRate).toBeGreaterThan(0.5);
  });

  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, reader, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
    expect(Object.keys(reader.tiers).length).toBeGreaterThanOrEqual(3);
  });
});

// ------------------------------------------------------------------ levels

/**
 * Per-level judgement calls (graph letters A..E are indices 0..4):
 * which graphs look alike, where the decoy hides, the one pair a naive player
 * knows and the graphs a typical player can date.
 */
const LEVELS: Record<string, Omit<Case, "puzzle">> = {
  // A Thanksgiving, B Squid Game, C Leap year, D Wednesday, E Kobe Bryant; decoy Valentine's Day.
  Approachable: { families: [[0], [1, 3], [2], [4]], decoyFamily: 0, famous: 4, familiar: [0, 2, 4] },
  // A Ozzy Osbourne, B Eurovision, C The Last of Us, D Pope Francis, E Stranger Things; decoy Severance,
  // a streaming show whose seasons land near C's and E's spikes.
  Typical: { families: [[0, 3], [2, 4], [1]], decoyFamily: 1, famous: 3, familiar: [1, 3] },
  // A Pele, B Solar eclipse, C Lionel Messi, D Aurora, E Diego Maradona; decoy Cristiano Ronaldo.
  Hard: { families: [[0, 2, 4], [1, 3]], decoyFamily: 0, famous: 2, familiar: [2] },
};

const levelCases = levelFile.levels.map((l) => {
  const kind = l.name.split(":")[0]!;
  const config = LEVELS[kind];
  if (!config) throw new Error(`no simulation config for level "${l.name}"`);
  return { kind, name: l.name, c: { ...config, puzzle: l.puzzle as Puzzle } };
});

const LEVEL_RUNS = 3000;

describe("level difficulty", () => {
  const results = levelCases.map(({ kind, c }, i) => {
    const run = (bot: Bot, seed: number) => simulate(bot, seed + 10 * i, Array.from({ length: LEVEL_RUNS / PER_PUZZLE }, () => c));
    return {
      kind,
      random: run(randomBot, 21),
      naive: run(naiveBot, 22),
      skipper: run(skipperBot, 23),
      reader: run(readerBot, 24),
      player: run(playerBot, 25),
      strong: run(strongBot, 26),
    };
  });
  if (process.env.SIM_TABLE) {
    for (const r of results) {
      console.log(r.kind);
      const { kind: _, ...bots } = r;
      console.table(
        Object.fromEntries(
          Object.entries(bots).map(([bot, x]) => [bot, { win: x.winRate, perfect: x.perfectRate, mean: Math.round(x.meanScore), tiers: JSON.stringify(x.tiers) }]),
        ),
      );
    }
  }

  it("has a config for every level", () => {
    expect(results.map((r) => r.kind)).toEqual(["Approachable", "Typical", "Hard"]);
  });

  it("models a typical player who knows at least what the naive one does", () => {
    for (const { c } of levelCases) expect(c.familiar).toContain(c.famous);
  });

  it.each(results)("$kind passes the depth gates", (r) => {
    expect(r.random.winRate).toBeLessThanOrEqual(0.1);
    expect(r.naive.winRate).toBeLessThanOrEqual(0.4);
    expect(r.naive.medianScore).toBeLessThan(60);
    expect(r.strong.winRate - r.skipper.winRate).toBeGreaterThanOrEqual(0.25);
    expect(r.strong.winRate).toBe(1);
    expect(r.strong.perfectRate).toBe(1);
    const tiers = new Set([r.random, r.naive, r.skipper, r.reader, r.player].flatMap((x) => Object.keys(x.tiers)));
    expect(tiers.size).toBeGreaterThanOrEqual(3);
  });

  it("gets harder from Approachable to Hard, for a typical player and for a pure shape reader, and Hard stays winnable", () => {
    const [easy, mid, hard] = results.map((r) => r.player);
    expect(easy!.perfectRate).toBeGreaterThan(mid!.perfectRate);
    expect(mid!.perfectRate).toBeGreaterThan(hard!.perfectRate);
    expect(easy!.winRate).toBeGreaterThan(mid!.winRate);
    expect(mid!.winRate).toBeGreaterThan(hard!.winRate);
    expect(easy!.meanScore).toBeGreaterThan(mid!.meanScore + 5);
    expect(mid!.meanScore).toBeGreaterThan(hard!.meanScore);
    expect(hard!.winRate).toBeGreaterThanOrEqual(0.3);
    const [r1, r2, r3] = results.map((r) => r.reader);
    expect(r1!.winRate).toBeGreaterThanOrEqual(r2!.winRate);
    expect(r2!.winRate).toBeGreaterThan(r3!.winRate);
  });
});
