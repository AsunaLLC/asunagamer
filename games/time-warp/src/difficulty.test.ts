/**
 * Difficulty simulation (see .claude/skills/purrhaps-game-generation).
 *
 * Time Warp is decided by how well you remember when things happened, so the
 * bots model recall: each one guesses every date with Gaussian noise and submits
 * the order of its guesses. If that's wrong, it submits again: the closest order
 * to its guesses that agrees with every arrow. Bots are named by their median
 * recall error. Results go in games/time-warp/LEVELS.md.
 */
import { describe, expect, it } from "vitest";
import { pairs } from "@purrhaps/play/pairs";
import { contentSeed, seededShuffle } from "@purrhaps/play/shuffle";
import levelFile from "../../../content/levels/time-warp.json";
import { parsePuzzle, type Puzzle } from "./content";
import { NEAR_MISS_SCORE, outcomeOf, SIZE } from "./logic";

const RUNS = 4000;
const YEAR_MS = 365.25 * 86_400_000;
/** Median absolute recall error, in years. Gaussian sigma = median / 0.6745. */
const RECALL = { naive: 10, casual: 3, strong: 0.5 } as const;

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
const gauss = (r: Rand) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const years = (p: Puzzle) => p.entries.map((e) => Date.parse(`${e.date}T00:00:00Z`) / YEAR_MS);
const ids = () => Array.from({ length: SIZE }, (_, i) => i);

/** The order the game deals: orderGame shuffles by the payload's content seed. */
function dealt(raw: unknown) {
  const order = seededShuffle(ids(), contentSeed(raw));
  return pairs([...order]) === 28 ? order.reverse() : order;
}

type Bot = (raw: unknown, p: Puzzle, r: Rand) => number[][];
const isSorted = (o: readonly number[]) => o.every((id, i) => id === i);
const shuffle = (r: Rand) => seededShuffle(ids(), Math.floor(r() * 2 ** 31));

/** Slots each row may take after `first`: its own if it was right, else the way its arrow points. */
function allowedAfter(first: readonly number[]) {
  return ids().map((id) => {
    const at = first.indexOf(id);
    return ids().filter((s) => (at === id ? s === at : id < at ? s < at : s > at));
  });
}

/**
 * The order agreeing with every arrow that is closest to `rank` (each row's preferred slot):
 * rows placed in order of preference, each trying its nearest allowed slot first.
 */
function closestAllowed(first: readonly number[], rank: readonly number[]) {
  const allowed = allowedAfter(first);
  const byRank = ids().sort((a, b) => allowed[a]!.length - allowed[b]!.length || rank[a]! - rank[b]!);
  const order: number[] = Array(SIZE).fill(-1);
  const place = (k: number): boolean => {
    if (k === SIZE) return true;
    const id = byRank[k]!;
    const slots = [...allowed[id]!].sort((a, b) => Math.abs(a - rank[id]!) - Math.abs(b - rank[id]!));
    for (const s of slots) {
      if (order[s] !== -1) continue;
      order[s] = id;
      if (place(k + 1)) return true;
      order[s] = -1;
    }
    return false;
  };
  place(0);
  return order;
}

const twice = (first: number[], second: () => number[]) => (isSorted(first) ? [first] : [first, second()]);
/** Ignores the arrows: two blind shuffles. */
const randomBot: Bot = (_raw, _p, r) => twice(shuffle(r), () => shuffle(r));
/** Plays without the core mechanic: submits the dealt order untouched, twice. */
const skipperBot: Bot = (raw) => twice(dealt(raw), () => dealt(raw));
/** Knows no dates, reads every arrow: a random order that agrees with them. */
const arrowBot: Bot = (_raw, _p, r) => {
  const first = shuffle(r);
  return twice(first, () => closestAllowed(first, shuffle(r)));
};
const recallBot = (median: number): Bot => (_raw, p, r) => {
  const sigma = median / 0.6745;
  const guess = years(p).map((y) => y + sigma * gauss(r));
  const first = ids().sort((a, b) => guess[a]! - guess[b]!);
  const rank: number[] = [];
  first.forEach((id, i) => { rank[id] = i; });
  return twice(first, () => closestAllowed(first, rank));
};
const BOTS = {
  random: randomBot,
  skipper: skipperBot,
  arrows: arrowBot,
  naive: recallBot(RECALL.naive),
  casual: recallBot(RECALL.casual),
  strong: recallBot(RECALL.strong),
};

function tier(guesses: number[][]) {
  const s = outcomeOf(guesses);
  if (s.outcome === "lost") return "missed";
  return s.perfect ? "purrfect" : s.score >= 80 ? "great" : s.score >= 60 ? "good" : "cleared";
}

function simulate(puzzles: unknown[], bot: Bot, seed: number) {
  const r = rng(seed);
  const points: number[] = [];
  const tiers: Record<string, number> = {};
  let won = 0;
  let solved = 0;
  let near = 0;
  let perfect = 0;
  for (const raw of puzzles) {
    const p = parsePuzzle(raw);
    for (let k = 0; k < Math.ceil(RUNS / puzzles.length); k++) {
      const guesses = bot(raw, p, r);
      const s = outcomeOf(guesses);
      points.push(s.score);
      if (s.outcome === "won") won++;
      if (s.solved) solved++;
      if (s.score === NEAR_MISS_SCORE) near++;
      if (s.perfect) perfect++;
      tiers[tier(guesses)] = (tiers[tier(guesses)] ?? 0) + 1;
    }
  }
  points.sort((a, b) => a - b);
  return {
    winRate: won / points.length,
    /** Sorted the timeline (excludes near misses). */
    solveRate: solved / points.length,
    /** Still wrong after both, but 6 of 8 in the right spot: Cleared (Time Warp's documented exception). */
    nearRate: near / points.length,
    perfectRate: perfect / points.length,
    medianScore: points[points.length >> 1]!,
    meanScore: points.reduce((a, b) => a + b, 0) / points.length,
    tiers,
  };
}

type Stats = ReturnType<typeof simulate>;

function report(puzzles: unknown[]) {
  const names = Object.keys(BOTS) as (keyof typeof BOTS)[];
  return Object.fromEntries(names.map((name, i) => [name, simulate(puzzles, BOTS[name], 101 + i)])) as Record<keyof typeof BOTS, Stats>;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
function table(name: string, stats: ReturnType<typeof report>) {
  console.log(`\n${name}`);
  console.table(Object.fromEntries(Object.entries(stats).map(([bot, s]) => [bot, {
    win: pct(s.winRate), solved: pct(s.solveRate), "near miss": pct(s.nearRate), perfect: pct(s.perfectRate), "median score": s.medianScore, "mean score": Math.round(s.meanScore),
    tiers: Object.entries(s.tiers).map(([t, n]) => `${t} ${n}`).join(", "),
  }])));
}

/** Synthetic timelines: eight distinct dates spread over 5 to 25 years. */
function generated(count: number) {
  const r = rng(7);
  return Array.from({ length: count }, (_, n) => {
    const span = (5 + r() * 20) * YEAR_MS;
    const start = Date.parse("1950-01-01T00:00:00Z") + r() * 50 * YEAR_MS;
    const days = new Set<string>();
    while (days.size < SIZE) days.add(new Date(start + r() * span).toISOString().slice(0, 10));
    return { entries: [...days].sort().map((date, i) => ({ label: `Milestone ${n}.${i}`, date })) };
  });
}

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "time-warp").map((p) => p.puzzle));

describe("difficulty: levels", () => {
  const levels = levelFile.levels.map((level) => ({ name: level.name, raw: level.puzzle, stats: report([level.puzzle]) }));
  for (const { name, stats } of levels) table(name, stats);

  describe.each(levels)("$name", ({ stats }) => {
    it("guessing never sorts it, even reading every arrow", () => {
      expect(stats.random.winRate).toBeLessThanOrEqual(0.05);
      expect(stats.skipper.winRate).toBe(0);
      expect(stats.arrows.solveRate).toBeLessThanOrEqual(0.1);
      // The near-miss exception (ladder.test.ts): an arrow reader scrapes 30 now and then.
      expect(stats.arrows.nearRate).toBeLessThanOrEqual(0.15);
    });
    it("vague recall wins less often than it loses", () => {
      expect(stats.naive.winRate).toBeLessThanOrEqual(0.5);
    });
    it("sharp recall almost always wins, often on the first submission", () => {
      expect(stats.strong.winRate).toBeGreaterThanOrEqual(0.95);
      expect(stats.strong.perfectRate).toBeGreaterThan(0.3);
    });
    it("results spread across at least three Score tiers", () => {
      expect(new Set(Object.values(stats).flatMap((s) => Object.keys(s.tiers))).size).toBeGreaterThanOrEqual(3);
    });
  });

  it("ramps from approachable to hard for a casual player", () => {
    const casual = levels.map((l) => l.stats.casual.meanScore);
    expect(casual[0]!).toBeGreaterThan(casual[1]!);
    expect(casual[1]!).toBeGreaterThan(casual[2]!);
  });
});

describe("difficulty: queued days and generated timelines", () => {
  const daily = report(queued);
  const synthetic = report(generated(60));
  table(`Queued daily payloads (${queued.length})`, daily);
  table("Generated timelines (60, spans 5-25 years)", synthetic);

  it("guessing never pays and sharp recall wins", () => {
    for (const stats of [daily, synthetic]) {
      expect(stats.arrows.solveRate).toBeLessThanOrEqual(0.1);
      expect(stats.arrows.nearRate).toBeLessThanOrEqual(0.15);
      // Synthetic spans as short as 5 years put dates weeks apart; even sharp recall misses some.
      expect(stats.strong.winRate).toBeGreaterThanOrEqual(0.85);
    }
  });
});
