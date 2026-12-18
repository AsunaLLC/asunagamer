/**
 * Difficulty simulation (see .claude/skills/purrhaps-game-generation).
 *
 * Time Warp is decided by how well you remember when things happened, so the
 * bots model recall: each one guesses every date with Gaussian noise and locks
 * in the order of its guesses. Bots are named by their median recall error.
 * Results go in games/time-warp/PLAYTEST.md.
 */
import { describe, expect, it } from "vitest";
import { outOfPlace, pairs } from "@purrhaps/play/pairs";
import { contentSeed, seededShuffle } from "@purrhaps/play/shuffle";
import playtest from "../../../content/playtest/time-warp.json";
import { parsePuzzle, type Puzzle } from "./content";
import { PASS_OUT_OF_PLACE, scoreOrder, SIZE } from "./logic";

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

type Bot = (raw: unknown, p: Puzzle, r: Rand) => number[];
const randomBot: Bot = (_raw, _p, r) => seededShuffle(ids(), Math.floor(r() * 2 ** 31));
/** Plays without the core mechanic: locks in the dealt order untouched. */
const skipperBot: Bot = (raw) => dealt(raw);
const recallBot = (median: number): Bot => (_raw, p, r) => {
  const sigma = median / 0.6745;
  const guess = years(p).map((y) => y + sigma * gauss(r));
  return ids().sort((a, b) => guess[a]! - guess[b]!);
};
const BOTS = {
  random: randomBot,
  skipper: skipperBot,
  naive: recallBot(RECALL.naive),
  casual: recallBot(RECALL.casual),
  strong: recallBot(RECALL.strong),
};

function tier(order: number[]) {
  const s = scoreOrder(order);
  if (s.outcome === "lost") return "missed";
  return s.perfect ? "purrfect" : s.score >= 80 ? "great" : s.score >= 60 ? "good" : "cleared";
}

function simulate(puzzles: unknown[], bot: Bot, seed: number) {
  const r = rng(seed);
  const scores: number[] = [];
  const points: number[] = [];
  const tiers: Record<string, number> = {};
  let won = 0;
  let perfect = 0;
  for (const raw of puzzles) {
    const p = parsePuzzle(raw);
    for (let k = 0; k < Math.ceil(RUNS / puzzles.length); k++) {
      const order = bot(raw, p, r);
      const s = scoreOrder(order);
      scores.push(s.misplaced);
      points.push(s.score);
      if (s.outcome === "won") won++;
      if (s.perfect) perfect++;
      tiers[tier(order)] = (tiers[tier(order)] ?? 0) + 1;
    }
  }
  scores.sort((a, b) => a - b);
  points.sort((a, b) => a - b);
  return {
    winRate: won / scores.length,
    perfectRate: perfect / scores.length,
    medianMisplaced: scores[scores.length >> 1]!,
    medianScore: points[points.length >> 1]!,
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
    win: pct(s.winRate), perfect: pct(s.perfectRate), "median score": s.medianScore, "median out of place": s.medianMisplaced,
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

describe("difficulty: playtest levels", () => {
  const levels = playtest.levels.map((level) => ({ name: level.name, raw: level.puzzle, stats: report([level.puzzle]) }));
  for (const { name, raw, stats } of levels) table(`${name} (dealt order: score ${scoreOrder(dealt(raw)).score}, ${outOfPlace(dealt(raw))} out of place)`, stats);

  describe.each(levels)("$name", ({ raw, stats }) => {
    // About 4% of all 40,320 orders have 2 or fewer out of place, so a blind shuffle
    // almost never clears.
    it("random play rarely wins", () => expect(stats.random.winRate).toBeLessThanOrEqual(0.2));
    it("locking in the dealt order loses", () => {
      expect(outOfPlace(dealt(raw))).toBeGreaterThan(PASS_OUT_OF_PLACE);
      expect(stats.strong.winRate - stats.skipper.winRate).toBeGreaterThanOrEqual(0.25);
    });
    it("vague recall usually loses", () => {
      // Out of place (pass at 2).
      expect(stats.naive.winRate).toBeLessThanOrEqual(0.45);
      expect(stats.naive.medianMisplaced).toBeGreaterThan(PASS_OUT_OF_PLACE);
    });
    it("sharp recall usually wins, sometimes purrfectly", () => {
      // Pass at 2 out of place: close dates cost even a sharp player now and then.
      expect(stats.strong.winRate).toBeGreaterThanOrEqual(0.85);
      expect(stats.strong.perfectRate).toBeGreaterThan(0);
    });
    it("results spread across at least three Score tiers", () => {
      expect(new Set(Object.values(stats).flatMap((s) => Object.keys(s.tiers))).size).toBeGreaterThanOrEqual(3);
    });
  });

  it("ramps from approachable to hard for a casual player", () => {
    const casual = levels.map((l) => l.stats.casual.winRate);
    expect(casual[0]!).toBeGreaterThan(casual[1]!);
    expect(casual[1]!).toBeGreaterThan(casual[2]!);
  });
});

describe("difficulty: queued days and generated timelines", () => {
  const daily = report(queued);
  const synthetic = report(generated(60));
  table(`Queued daily payloads (${queued.length})`, daily);
  table("Generated timelines (60, spans 5-25 years)", synthetic);

  it("random play rarely wins and sharp recall always does", () => {
    for (const stats of [daily, synthetic]) {
      expect(stats.random.winRate).toBeLessThanOrEqual(0.2);
      // Synthetic spans as short as 5 years put dates weeks apart; a few adjacent swaps can cost a pass.
      expect(stats.strong.winRate).toBeGreaterThanOrEqual(0.85);
    }
  });
});
