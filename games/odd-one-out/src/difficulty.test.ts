/**
 * Difficulty simulation (from the purrhaps-game-generation skill template),
 * run on each level in content/levels/odd-one-out.json and, for reference, the queued dailies.
 *
 * Odd One Out is a knowledge game, so there is no solver to find. Three bots are
 * objective: Random taps any item, Surface picks the item whose spelling stands
 * out (length, word count, first or last letters, doubled letters), and Strong
 * knows every connection. The player bots are a model: each round carries an
 * authored difficulty (1 everyday, 2 general knowledge, 3 specialist) and a
 * lure, the item a first glance suggests. A player knows a round with a chance
 * set by their profile; otherwise they take the lure half the time and tap one
 * of the other three at random. Ratings and lures are judgement calls,
 * recorded beside the rounds in ANNOTATIONS so they can be argued with.
 */
import { describe, expect, it } from "vitest";
import type { Puzzle } from "./content";
import { summarize } from "./logic";
import { levels as levelLibrary, queuedPuzzles } from "./levels";

type Difficulty = 1 | 2 | 3;
interface Note {
  d: Difficulty;
  lure: string;
}

const ANNOTATIONS: Record<string, Note[]> = {
  l1: [
    { d: 1, lure: "Balinese" }, // sounds like a language, not a cat
    { d: 1, lure: "Bolivia" }, // borders the Pacific coast it lost to Chile
    { d: 1, lure: "Up" }, // the odd-looking title
    { d: 2, lure: "Macbeth" }, // a real king, so it feels like a history play
    { d: 2, lure: "Flute" }, // made of metal, like the trumpet
    { d: 2, lure: "Tomato" }, // the famous "actually a fruit"
  ],
  l2: [
    { d: 1, lure: "Newt" }, // looks like a lizard
    { d: 2, lure: "Vacation" }, // the long one, if you miss the hidden word
    { d: 2, lure: "Peanut" }, // the one called a nut
    { d: 3, lure: "Finland" }, // Nordic, like Denmark
    { d: 2, lure: "The Night Café" }, // the least famous of the four
    { d: 3, lure: "61" }, // feels less prime than 87
  ],
  l3: [
    { d: 3, lure: "Banana" }, // nothing like a berry
    { d: 3, lure: "Algorithm" }, // a computer word, close to Greek arithmos
    { d: 2, lure: "Stapes" }, // the bone nobody has heard of
    { d: 3, lure: "Margay" }, // the unfamiliar name
    { d: 3, lure: "Flushing Meadows" }, // a park, not a famous court
    { d: 2, lure: "Iceland" }, // was Danish until 1944
  ],
  "daily #2": [
    { d: 2, lure: "Lynx" },
    { d: 1, lure: "September" },
    { d: 2, lure: "Copenhagen" },
    { d: 3, lure: "Cu" },
    { d: 1, lure: "Level" },
    { d: 2, lure: "Pluto" }, // the demoted planet
  ],
  "daily #6": [
    { d: 2, lure: "Xenon" }, // the unfamiliar name
    { d: 2, lure: "Opossum" }, // the American one
    { d: 2, lure: "Atlanta" }, // the least famous Games
    { d: 3, lure: "Romanian" }, // Balkan, like Albanian
    { d: 2, lure: "Libra" }, // the only object
    { d: 2, lure: "League" }, // sounds like sport
  ],
};

/** Chance a player knows a round's connection, by difficulty 1, 2, 3. */
const PROFILES = {
  casual: [0.85, 0.45, 0.15],
  typical: [0.95, 0.7, 0.35],
  keen: [0.99, 0.9, 0.65],
} as const;

const RUNS = 20_000;

/** Small seeded PRNG so runs are reproducible. */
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
const choose = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;

type Bot = (puzzle: Puzzle, notes: Note[], r: Rand) => string[];

/** The item whose spelling stands out most from the other three. */
export function surfacePick(choices: readonly string[]): string {
  const letters = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
  const features: ((s: string) => string | number | boolean)[] = [
    (s) => letters(s).length,
    (s) => s.trim().split(/\s+/).length,
    (s) => letters(s)[0] ?? "",
    (s) => letters(s).slice(-2),
    (s) => /(.)\1/i.test(s),
    (s) => /^\d+$/.test(s),
  ];
  const outlier = (i: number) =>
    features.filter((f) => {
      const [mine, ...rest] = [choices[i]!, ...choices.filter((_, j) => j !== i)].map(f);
      return rest.every((v) => v === rest[0]) && mine !== rest[0];
    }).length;
  const gap = (i: number) => {
    const others = choices.filter((_, j) => j !== i).map((s) => letters(s).length);
    return Math.abs(letters(choices[i]!).length - others.reduce((a, b) => a + b, 0) / others.length);
  };
  const ranked = choices.map((c, i) => ({ c, o: outlier(i), g: gap(i), i }));
  ranked.sort((a, b) => b.o - a.o || b.g - a.g || a.i - b.i);
  return ranked[0]!.c;
}

const bots: Record<string, Bot> = {
  random: (p, _n, r) => p.rounds.map((round) => choose(round.choices, r)),
  surface: (p) => p.rounds.map((round) => surfacePick(round.choices)),
  /** Knows the everyday rounds like a casual player, and takes the lure everywhere else. */
  firstGlance: (p, notes, r) =>
    p.rounds.map((round, i) => (notes[i]!.d === 1 && r() < PROFILES.casual[0] ? round.odd : notes[i]!.lure)),
  ...Object.fromEntries(
    Object.entries(PROFILES).map(([name, knows]): [string, Bot] => [
      name,
      (p, notes, r) =>
        p.rounds.map((round, i) => {
          const { d, lure } = notes[i]!;
          if (r() < knows[d - 1]!) return round.odd;
          return r() < 0.5 ? lure : choose(round.choices.filter((c) => c !== lure), r);
        }),
    ]),
  ),
  strong: (p) => p.rounds.map((round) => round.odd),
};

function tier(s: ReturnType<typeof summarize>) {
  return s.outcome === "lost" ? "missed" : s.perfect ? "purrfect" : s.score >= 80 ? "great" : s.score >= 60 ? "good" : "cleared";
}

function simulate(puzzle: Puzzle, notes: Note[], bot: Bot, seed: number) {
  const r = rng(seed);
  const runs = Array.from({ length: RUNS }, () => summarize(puzzle, bot(puzzle, notes, r)));
  const tiers: Record<string, number> = {};
  for (const s of runs) tiers[tier(s)] = (tiers[tier(s)] ?? 0) + 1;
  const points = runs.map((s) => s.points).sort((a, b) => a - b);
  const pct = (n: number) => Math.round((1000 * n) / runs.length) / 10;
  return {
    win: pct(runs.filter((s) => s.outcome === "won").length),
    purrfect: pct(tiers.purrfect ?? 0),
    medianCaught: points[Math.floor(points.length / 2)]!,
    meanCaught: Math.round((10 * points.reduce((a, b) => a + b, 0)) / runs.length) / 10,
    tiers,
  };
}

type Result = ReturnType<typeof simulate>;

function simulateAll(puzzle: Puzzle, notes: Note[]) {
  return Object.fromEntries(Object.entries(bots).map(([name, bot], k) => [name, simulate(puzzle, notes, bot, 11 + k)])) as Record<
    keyof typeof bots,
    Result
  >;
}

const levels = levelLibrary();
const results = Object.fromEntries(levels.map((l) => [l.id, simulateAll(l.puzzle, ANNOTATIONS[l.id]!)]));
/**
 * Lures for days still private: the content repo's sim/odd-one-out.json (content/sim/ here),
 * merged in so future answers stay out of this public file.
 */
const PRIVATE = Object.values(
  import.meta.glob<{ annotations?: Record<string, Note[]> }>("../../../content/sim/odd-one-out.json", { eager: true, import: "default" }),
)[0];
Object.assign(ANNOTATIONS, PRIVATE?.annotations);
// The queued dailies, for reference, each with the "daily #n" notes whose lures it holds.
const dailies = queuedPuzzles();
const dailyNotes = Object.keys(ANNOTATIONS).filter((k) => k.startsWith("daily "));
for (const puzzle of dailies) {
  const key = dailyNotes.find((k) => ANNOTATIONS[k]!.length === puzzle.rounds.length && ANNOTATIONS[k]!.every((n, j) => puzzle.rounds[j]!.choices.includes(n.lure)));
  if (key) results[key] = simulateAll(puzzle, ANNOTATIONS[key]!);
}
for (const [name, byBot] of Object.entries(results)) {
  console.log(name);
  console.table(Object.fromEntries(Object.entries(byBot).map(([bot, { tiers: _t, ...row }]) => [bot, row])));
}

describe("annotations", () => {
  it.each(levels.map((l) => [l.id, l] as const))("%s has a real lure that isn't the misfit in every round", (name, level) => {
    const notes = ANNOTATIONS[name]!;
    expect(notes).toHaveLength(level.puzzle.rounds.length);
    level.puzzle.rounds.forEach((round, i) => {
      expect(round.choices).toContain(notes[i]!.lure);
      expect(notes[i]!.lure).not.toBe(round.odd);
    });
  });
});

describe.each(levels.map((l) => [l.id] as const))("difficulty: %s", (name) => {
  const r = results[name]!;
  it("random tapping rarely wins", () => expect(r.random!.win).toBeLessThanOrEqual(5));
  it("spelling alone never gives the misfits away", () => expect(surfaceCaught(name)).toBeLessThanOrEqual(2));
  it("first glance loses", () => expect(r.firstGlance!.win).toBeLessThanOrEqual(10));
  it("a player who knows every connection gets a Purrfect", () => expect(r.strong!.purrfect).toBe(100));
  it("results spread across at least three Score tiers", () => {
    const seen = new Set(["casual", "typical", "keen"].flatMap((b) => Object.keys(r[b]!.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});

function surfaceCaught(name: string) {
  const level = levels.find((l) => l.id === name)!;
  return level.puzzle.rounds.filter((round) => surfacePick(round.choices) === round.odd).length;
}

describe("the three levels ramp up", () => {
  const [easy, mid, hard] = ["l1", "l2", "l3"].map((n) => results[n]!);
  it("l1 (Approachable): most casual players win", () => {
    expect(easy!.casual!.win).toBeGreaterThanOrEqual(50);
    expect(easy!.typical!.win).toBeGreaterThanOrEqual(85);
  });
  it("l2 (Typical): a typical player usually wins, a casual one usually doesn't", () => {
    expect(mid!.typical!.win).toBeGreaterThanOrEqual(50);
    expect(mid!.typical!.win).toBeLessThanOrEqual(80);
    expect(mid!.casual!.win).toBeLessThanOrEqual(45);
    expect(mid!.keen!.win).toBeGreaterThanOrEqual(85);
  });
  it("l3 (Hard): a keen player still wins most, a typical one less than half", () => {
    expect(hard!.keen!.win).toBeGreaterThanOrEqual(60);
    expect(hard!.typical!.win).toBeLessThanOrEqual(50);
    expect(hard!.casual!.win).toBeLessThanOrEqual(20);
  });
  it("each level is harder than the last for the same player", () => {
    for (const bot of ["casual", "typical", "keen"]) {
      expect(easy![bot]!.meanCaught).toBeGreaterThan(mid![bot]!.meanCaught);
      expect(mid![bot]!.meanCaught).toBeGreaterThan(hard![bot]!.meanCaught);
    }
  });
});
