/**
 * Difficulty simulation (Purrhaps game-generation skill, depth-and-difficulty).
 *
 * Ranked is a knowledge ordering game with three submissions: each bot
 * "remembers" every value with some error and sorts by what it remembers. After
 * a submission it keeps the rows marked right and re-sorts the rest into the
 * free places, thinking again (fresh error) about each.
 * Errors are multiplicative (noise on log value), because people misjudge
 * sizes by a factor, not by a fixed amount. The naive bot (the obvious
 * heuristic that skips the measure) ranks by a tempting proxy instead. Keep
 * this committed so new content can't quietly make the game trivial or
 * impossible.
 *
 * Gated: random and proxy play lose, sharp knowledge wins and can go purrfect,
 * results spread over three tiers, and the levels get harder in order.
 * Reported, not gated: rough knowledge (within a factor of 3), which clears
 * shelves whose values are spread out, so how close the values sit sets the
 * difficulty.
 *
 * Runs on every scheduled Ranked day and every level in content/levels.
 */
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/ranked.json";
import { type Puzzle, parsePuzzle } from "./content";
import { outcomeOf, TRIES } from "./score";

const RUNS = 4000;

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
const normal = (r: Rand) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

/**
 * The proxy a player might sort by instead, most-first, per puzzle title.
 * Planets: the rote order from the Sun. Countries by area: population.
 * Metals: density ("heavy means hard to melt"). Moons: size of the host planet.
 * Highest points: the country's land area ("big country, big mountain").
 */
const PROXIES: Record<string, string[]> = {
  "Equatorial diameter: largest first": ["Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"],
  "Surface area: largest first": ["India", "Mexico", "Japan", "Egypt", "United Kingdom", "Argentina", "Canada", "Australia"],
  "Melting point: highest first": ["Gold", "Tungsten", "Lead", "Silver", "Copper", "Iron", "Tin", "Aluminum"],
  "Mean diameter: largest first": ["Ganymede", "Io", "Europa", "Titan", "Rhea", "Titania", "Triton", "The Moon"],
  "Each country's highest point: tallest first": ["United States", "Brazil", "Argentina", "Tanzania", "Japan", "United Kingdom", "Nepal", "Switzerland"],
  // Ranked by age, oldest first: a measure a player might confuse with height.
  "Height: tallest first": ["Big Ben's tower", "Brooklyn Bridge", "Statue of Liberty", "Eiffel Tower", "Empire State Building", "Golden Gate Bridge", "Sydney Opera House", "Burj Khalifa"],
};

/**
 * Sim data for days still private: the content repo's sim/ranked.json (content/sim/ here), merged
 * into the tables above. It keeps future answers out of this public file. Absent, it adds nothing.
 */
const PRIVATE = Object.values(
  import.meta.glob<{ proxies?: Record<string, string[]> }>("../../../content/sim/ranked.json", { eager: true, import: "default" }),
)[0];
Object.assign(PROXIES, PRIVATE?.proxies);

interface Run { won: boolean; score: number; perfect: boolean; misplaced: number }

/**
 * A bot turns a puzzle into its next order: `order[i]` is the answer index placed at spot i.
 * `last` is its previous submission (null on the first): rows where `last[i] === i` were marked right.
 */
type Bot = (p: Puzzle, r: Rand, last: number[] | null) => number[];

/** Keeps the rows marked right and lets `rank` order the rest into the free places. */
const keepHits = (last: number[] | null, rank: (free: number[]) => number[]) => {
  if (!last) return null;
  const freeSpots = last.flatMap((id, i) => (id === i ? [] : [i]));
  const next = [...last];
  rank(freeSpots.map((i) => last[i]!)).forEach((id, k) => (next[freeSpots[k]!] = id));
  return next;
};

const shuffle = (a: number[], r: Rand) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

/** Knows nothing, but keeps what the marks say is right. */
const marksOnly: Bot = (p, r, last) => keepHits(last, (free) => shuffle(free, r)) ?? shuffle(p.entries.map((_, i) => i), r);

const random: Bot = (p, r) => {
  const order = p.entries.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
};

/** Remembers each value within a factor of e^sigma (one standard deviation) and sorts by memory. */
const remembers = (sigma: number): Bot => (p, r, last) => {
  const descending = p.entries.length > 1 && p.entries[0]!.value > p.entries[1]!.value;
  const sort = (ids: number[]) =>
    ids
      .map((i) => ({ i, v: Math.log(p.entries[i]!.value) + sigma * normal(r) }))
      .sort((a, b) => (descending ? b.v - a.v : a.v - b.v))
      .map((g) => g.i);
  return keepHits(last, sort) ?? sort(p.entries.map((_, i) => i));
};

/** Sorts by the proxy, then knows nothing more than the marks. */
const proxy: Bot = (p, r, last) => {
  const names = PROXIES[p.title];
  if (!names) throw new Error(`No proxy for "${p.title}"`);
  return keepHits(last, (free) => shuffle(free, r)) ?? names.map((name) => p.entries.findIndex((e) => e.label === name));
};

function play(p: Puzzle, bot: Bot, r: Rand): Run {
  const guesses: number[][] = [];
  while (guesses.length < TRIES) {
    const next = bot(p, r, guesses.at(-1) ?? null);
    guesses.push(next);
    if (next.every((id, i) => id === i)) break;
  }
  const o = outcomeOf(guesses);
  return { won: o.outcome === "won", score: o.score, perfect: o.perfect, misplaced: o.misplaced };
}

const tier = (x: Run) =>
  !x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";

function simulate(p: Puzzle, bot: Bot, seed: number, runs = RUNS) {
  const r = rng(seed);
  const all = Array.from({ length: runs }, () => play(p, bot, r));
  const misplaced = all.map((x) => x.misplaced).sort((a, b) => a - b);
  const tiers: Record<string, number> = {};
  for (const x of all) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  const pct = (n: number) => `${Math.round((n / runs) * 1000) / 10}%`;
  return {
    winRate: all.filter((x) => x.won).length / runs,
    meanScore: all.reduce((t, x) => t + x.score, 0) / runs,
    perfectRate: all.filter((x) => x.perfect).length / runs,
    medianMisplaced: misplaced[Math.floor(runs / 2)]!,
    // Players see only this: the 0..100 score ("Score 80").
    medianScore: all.map((x) => x.score).sort((a, b) => a - b)[Math.floor(runs / 2)]!,
    tiers,
    spread: Object.entries(tiers).map(([t, n]) => `${t} ${pct(n)}`).join(", "),
  };
}

const days = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  }),
).flatMap((d) => d.puzzles.filter((x) => x.game === "ranked").map((x) => ({ name: "daily", puzzle: x.puzzle })));

const cases = [...days, ...library.levels].map(({ name, puzzle }) => ({ name, puzzle: parsePuzzle(puzzle) }));

describe.each(cases)("$name: $puzzle.title", ({ puzzle }) => {
  const rand = simulate(puzzle, random, 11);
  const marks = simulate(puzzle, marksOnly, 16);
  const naive = simulate(puzzle, proxy, 12);
  const rough = simulate(puzzle, remembers(Math.log(3)), 13);
  const typical = simulate(puzzle, remembers(0.35), 14);
  const strong = simulate(puzzle, remembers(0.1), 15);
  const row = ({ winRate, perfectRate, medianScore, spread }: ReturnType<typeof simulate>) =>
    ({ winRate, perfectRate, medianScore, spread });
  console.table({ random: row(rand), "marks only": row(marks), "naive (proxy)": row(naive), "rough (x3)": row(rough),
    "typical (±35%)": row(typical), "strong (±10%)": row(strong) });

  it("random play rarely wins, even reading the marks", () => {
    expect(rand.winRate).toBeLessThanOrEqual(0.05);
    expect(marks.winRate).toBeLessThanOrEqual(0.15);
  });
  it("ranking by a tempting proxy instead of the measure mostly loses", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.3);
    expect(strong.winRate - naive.winRate).toBeGreaterThanOrEqual(0.5);
  });
  it("someone who knows the values wins, and can go purrfect", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.9);
    expect(strong.perfectRate).toBeGreaterThan(0);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([rand, naive, rough, typical, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});

describe("levels", () => {
  // The typical player (values within about ±35%) scores less on average at each level.
  const typical = library.levels.map(({ puzzle }, i) => simulate(parsePuzzle(puzzle), remembers(0.35), 20 + i));
  console.table(typical.map(({ winRate, meanScore, perfectRate }) => ({ winRate, meanScore, perfectRate })));
  it("get harder in order, from approachable to hard", () => {
    expect(library.levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    for (let i = 1; i < typical.length; i++) expect(typical[i]!.meanScore).toBeLessThan(typical[i - 1]!.meanScore - 3);
    expect(typical[0]!.winRate).toBeGreaterThanOrEqual(0.85);
  });
});
