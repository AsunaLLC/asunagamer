/**
 * Difficulty simulation (see the purrhaps-game-generation skill,
 * references/depth-and-difficulty.md). Bots play the real rules from logic.ts
 * on today's fact file and on generated files about other well-known
 * musicians, and the test asserts the depth targets.
 *
 * Curiosity is a knowledge game, so each bot has a knowledge model: for every
 * person in the pool (src/sim-pool.json, Wikidata) and every row, the bot
 * either knows that fact or doesn't. When it knows a person's fact and the
 * revealed row contradicts it, that person is ruled out. Everyone is assumed to
 * know whether a famous person is alive (the "Died" label alone tells you).
 */
import { describe, expect, it } from "vitest";
// The first day Mewtex scheduled this game on (content/daily/ holds days of three puzzles).
const today = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles).find((p) => p.game === "curiosity")!;
import { isValidPuzzle, livesLeft, type Move, play, peeked, type Puzzle, resultOf, type State, statusOf } from "./logic";
import pool from "./sim-pool.json";

const MAX_TRIES = 6; // keep in step with package.json purrhaps.maxTries
const GENERATED = 59;
const SEEDS = 2;

// ---------------------------------------------------------------- the pool

interface Person {
  q: number;
  n: string;
  l: number;
  b: number | null;
  d: number | null;
  bn?: number;
  [property: string]: unknown;
}

const PEOPLE = pool.people as Person[];
const ids = (p: Person, property: string): number[] => (p[property] as number[] | undefined) ?? [];

/** What a revealed row tells you, in pool terms. */
type Fact =
  | { kind: "born"; year: number }
  | { kind: "died"; year: number }
  | { kind: "birthName" }
  | { kind: "set"; property: string; ids: number[] };

interface SimFile {
  puzzle: Puzzle;
  subject: Person;
  rows: Fact[][];
}

/** Rows of a real fact file, read back from the Wikidata sources it records. */
function factsFromSources(sources: string[], subject: Person): Fact[] {
  const facts: Fact[] = [];
  const sets = new Map<string, number[]>();
  for (const s of sources) {
    if (s === "P569" && subject.b !== null) facts.push({ kind: "born", year: subject.b });
    else if (s === "P570" && subject.d !== null) facts.push({ kind: "died", year: subject.d });
    else if (s.startsWith("P1477")) facts.push({ kind: "birthName" });
    else {
      // Facts about the subject itself; chained ones (a birthplace's country then) are skipped.
      const m = /^(P\d+):Q(\d+)$/.exec(s);
      if (m) sets.set(m[1]!, [...(sets.get(m[1]!) ?? []), Number(m[2])]);
    }
  }
  for (const [property, list] of sets) facts.push({ kind: "set", property, ids: list });
  return facts;
}

function todayFile(): SimFile {
  const puzzle = today.puzzle as Puzzle;
  const subject = PEOPLE.find((p) => `Q${p.q}` === puzzle.source.item);
  if (!subject) throw new Error(`${puzzle.source.item} is not in the simulation pool`);
  return { puzzle, subject, rows: today.puzzle.fields.map((f) => factsFromSources((f as unknown as { sources: string[] }).sources, subject)) };
}

/** The same kind of file for another musician: the rows they have, in today's order, first few values of each. */
function generatedFile(subject: Person): SimFile | null {
  const rows: { label: string; facts: Fact[] }[] = [];
  const set = (label: string, property: string, count: number) => {
    const list = ids(subject, property).slice(0, count);
    if (list.length > 0) rows.push({ label, facts: [{ kind: "set", property, ids: list }] });
  };
  set("Occupation", "P106", 4);
  set("Instruments", "P1303", 3);
  set("Genres", "P136", 4);
  set("Record labels", "P264", 5);
  set("Award", "P166", 1);
  set("Notable work", "P800", 1);
  set("Education", "P69", 1);
  if (subject.b !== null) rows.push({ label: "Born", facts: [{ kind: "born", year: subject.b }] });
  set("Birthplace", "P19", 1);
  if (subject.d !== null) {
    const where = ids(subject, "P20").slice(0, 1);
    rows.push({
      label: "Died",
      facts: [{ kind: "died", year: subject.d }, ...(where.length ? [{ kind: "set" as const, property: "P20", ids: where }] : [])],
    });
  }
  if (rows.length < 8) return null;
  const puzzle: Puzzle = {
    answer: subject.n,
    accept: [subject.n],
    description: "",
    fields: rows.map((r) => ({ label: r.label, value: "hidden" })),
    source: { item: `Q${subject.q}` },
  };
  return { puzzle, subject, rows: rows.map((r) => r.facts) };
}

function files(): SimFile[] {
  const out = [todayFile()];
  for (const p of PEOPLE) {
    if (out.length > GENERATED) break;
    if (p.q === out[0]!.subject.q) continue;
    const f = generatedFile(p);
    if (f) out.push(f);
  }
  return out;
}

// ---------------------------------------------------------- knowledge

function hash(...xs: number[]): number {
  let h = 2166136261;
  for (const x of xs) {
    h ^= x;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  return ((h >>> 0) % 100000) / 100000;
}

/** How likely a typical player knows each kind of row, for the most famous people. */
const RECALL: Record<string, number> = {
  Occupation: 0.5,
  Instruments: 0.5,
  Genres: 0.5,
  "Record labels": 0.15,
  Award: 0.2,
  "Notable work": 0.4,
  Education: 0.1,
  Born: 0.25,
  Birthplace: 0.25,
  Died: 0.4,
};

/** 0.1 for the least linked people in the pool, 1 from 160 sitelinks up. */
const fame = (p: Person) => Math.max(0.1, Math.min(1, (p.l - 40) / 120));

/** Whether the player knows item `item` (a date, a place, one value of a list) of `person`'s row `row`. */
type Knows = (person: Person, row: number, item?: number) => boolean;
const knowsAll: Knows = () => true;
const typical =
  (file: SimFile, seed: number): Knows =>
  (person, row, item = 0) =>
    hash(seed, person.q, row, item) < fame(person) * (RECALL[file.puzzle.fields[row]!.label] ?? 0.3);

/** How many pool members share one value of a property: the odds of a coincidence. */
const frequency = new Map<string, number>();
function rate(property: string, value: number): number {
  const key = `${property}:${value}`;
  let f = frequency.get(key);
  if (f === undefined) {
    f = Math.max(0.002, PEOPLE.filter((p) => ids(p, property).includes(value)).length / PEOPLE.length);
    frequency.set(key, f);
  }
  return f;
}
const yearRate = (key: "b" | "d", year: number) =>
  Math.max(0.002, PEOPLE.filter((p) => p[key] === year).length / PEOPLE.length);

/** List properties whose values are shared categories rather than one person's own works, awards or places. */
const CATEGORIES = new Set(["P106", "P1303", "P136"]);

/**
 * How well `person` explains a revealed row, for this player: 1 for each item
 * they know fits, 0 for a date they know doesn't, and the item's coincidence
 * rate otherwise. Lists are judged value by value, and rare categories are
 * less often known (you may know someone sang without knowing they were a
 * graphic designer).
 */
function likelihood(person: Person, file: SimFile, row: number, knows: Knows, facts = file.rows[row]!): number {
  let w = 1;
  let item = 0;
  const perfect = knows === knowsAll;
  for (const fact of facts) {
    if (fact.kind === "born" || fact.kind === "died") {
      const key = fact.kind === "born" ? "b" : "d";
      const fits = person[key] === null || person[key] === fact.year;
      w *= knows(person, row, item++) ? (fits ? 1 : 0) : yearRate(key, fact.year);
    } else if (fact.kind === "birthName") {
      w *= knows(person, row, item++) ? (person.q === file.subject.q ? 1 : 0) : 0.002;
    } else {
      const have = ids(person, fact.property);
      for (const v of fact.ids) {
        // Players recognise a value they know; they don't know what someone *isn't*.
        // Missing data on Wikidata is not evidence either way.
        const fits = have.length === 0 || have.includes(v);
        // A rare category (graphic designer, Hammond organ) is trivia: less likely to be known.
        const trivia = CATEGORIES.has(fact.property) && hash(person.q, v, 17) >= Math.min(1, rate(fact.property, v) * 10);
        const known = knows(person, row, item) && !trivia;
        if (perfect) w *= fits ? 1 : 0;
        else w *= fits && known ? 1 : rate(fact.property, v);
        item++;
      }
    }
    if (w === 0) return 0;
  }
  return w;
}

/** How often a whole row fits a pool member: the weight of an unknown suspect when judging a peek. */
function baseRate(file: SimFile, row: number): number {
  const fit = PEOPLE.filter((p) => likelihood(p, file, row, knowsAll) > 0).length / PEOPLE.length;
  return Math.max(0.002, fit);
}

/** Famous people are likelier subjects. */
const prior = (p: Person) => (p.l / 100) ** 3;

interface Suspect {
  person: Person;
  weight: number;
}

/**
 * Suspects with their weight after what this player has seen (prior times the
 * likelihood of every peeked row). Heaviest first.
 */
function suspects(file: SimFile, state: State, knows: Knows): Suspect[] {
  const dead = file.puzzle.fields.some((f) => f.label === "Died");
  const tried = new Set(state.moves.flatMap((m) => (m.kind === "pounce" ? [m.name] : [])));
  const seen = peeked(state);
  const out: Suspect[] = [];
  for (const p of PEOPLE) {
    if ((p.d !== null) !== dead || tried.has(p.n)) continue;
    let weight = prior(p);
    for (const row of seen) weight *= likelihood(p, file, row, knows);
    if (weight > 0) out.push({ person: p, weight });
  }
  return out.sort((a, b) => b.weight - a.weight);
}

/** Share of the weight on the heaviest suspect. */
const topShare = (list: Suspect[]) => (list.length === 0 ? 1 : list[0]!.weight / list.reduce((a, s) => a + s.weight, 0));

/** What a row would show if `p` were the subject, in the shape of the real row. */
function hypothetical(p: Person, file: SimFile, row: number): Fact[] {
  return file.rows[row]!.map((f): Fact => {
    if (f.kind === "born") return { kind: "born", year: p.b ?? -1 };
    if (f.kind === "died") return { kind: "died", year: p.d ?? -1 };
    if (f.kind === "set") return { kind: "set", property: f.property, ids: ids(p, f.property).slice(0, f.ids.length) };
    return f;
  });
}

const LOOKAHEAD = 8;
const FIELD = 120;

/**
 * Expected confidence (weight share of the likeliest suspect) after peeking
 * `row`: imagine each of the likeliest suspects is the subject, reveal what the
 * row would then show, and re-weigh the field by this player's knowledge.
 */
function expectedConfidence(list: Suspect[], file: SimFile, row: number, knows: Knows): number {
  const field = list.slice(0, FIELD);
  const heads = field.slice(0, LOOKAHEAD);
  const headMass = heads.reduce((a, s) => a + s.weight, 0);
  let sum = 0;
  for (const h of heads) {
    const facts = hypothetical(h.person, file, row);
    let total = 0;
    let top = 0;
    for (const s of field) {
      const w = s.weight * likelihood(s.person, file, row, knows, facts);
      total += w;
      top = Math.max(top, w);
    }
    sum += (h.weight / headMass) * (total > 0 ? top / total : 0);
  }
  return sum;
}

// ---------------------------------------------------------------- bots

type Rand = () => number;
function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Bot = (file: SimFile, seed: number) => (state: State) => Move;

const closedRows = (file: SimFile, state: State) =>
  file.puzzle.fields.map((_, i) => i).filter((i) => !peeked(state).includes(i));
const canPeek = (file: SimFile, state: State) =>
  closedRows(file, state).length > 0 && livesLeft(state, file.puzzle, MAX_TRIES) > 1;
/** The name a player reaches for first: the heaviest suspect. */
const bestGuess = (list: Suspect[]): Move => ({ kind: "pounce", name: list[0]?.person.n ?? "Nobody" });
/** Players pounce once one suspect carries this share of the weight. */
const CONFIDENT = 0.6;

/** Random: any legal move, any name. */
const randomBot: Bot = (file, seed) => {
  const r = rng(seed);
  return (state) => {
    const rows = closedRows(file, state);
    if (canPeek(file, state) && r() < 0.5) return { kind: "peek", field: rows[Math.floor(r() * rows.length)]! };
    return { kind: "pounce", name: PEOPLE[Math.floor(r() * PEOPLE.length)]!.n };
  };
};

/** Naive: typical knowledge, peeks rows top to bottom, pounces on the likeliest name once confident. */
const naiveBot: Bot = (file, seed) => {
  const knows = typical(file, seed);
  return (state) => {
    const list = suspects(file, state, knows);
    if (!canPeek(file, state) || topShare(list) >= CONFIDENT) return bestGuess(list);
    return { kind: "peek", field: closedRows(file, state)[0]! };
  };
};

/** Mechanic-skipper: knows everyone's facts but never peeks; pounces through the likeliest names. */
const skipperBot: Bot = (file) => (state) => bestGuess(suspects(file, state, knowsAll));

/** Peeks the row it expects to make it most confident; pounces once confident. */
const reasoner =
  (knowsFor: (file: SimFile, seed: number) => Knows): Bot =>
  (file, seed) => {
    const knows = knowsFor(file, seed);
    return (state) => {
      const list = suspects(file, state, knows);
      if (!canPeek(file, state) || topShare(list) >= CONFIDENT) return bestGuess(list);
      let best = closedRows(file, state)[0]!;
      let bestConfidence = -1;
      for (const row of closedRows(file, state)) {
        const c = expectedConfidence(list, file, row, knows);
        if (c > bestConfidence) {
          bestConfidence = c;
          best = row;
        }
      }
      return { kind: "peek", field: best };
    };
  };

/** Strong: a perfect reasoner who knows every fact in the pool. */
const strongBot = reasoner(() => knowsAll);
/** Typical: the strong strategy with a typical player's knowledge (reported, not gated). */
const typicalBot = reasoner(typical);

// ---------------------------------------------------------------- runs

interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

function run(file: SimFile, bot: Bot, seed: number): Run {
  const next = bot(file, seed);
  let state: State = { moves: [] };
  while (statusOf(state, file.puzzle, MAX_TRIES) === "playing") {
    const after = play(state, file.puzzle, MAX_TRIES, next(state));
    // A refused move (repeat name) is replaced by a guaranteed-legal fresh pounce.
    state = after ?? play(state, file.puzzle, MAX_TRIES, { kind: "pounce", name: `Nobody ${state.moves.length}` })!;
  }
  const r = resultOf(state, file.puzzle, MAX_TRIES);
  return { won: r.outcome === "won", tries: r.tries, score: r.score, perfect: r.perfect };
}

const tierOf = (x: Run) =>
  !x.won ? "missed" : x.perfect || x.score === 100 ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";

function summarize(runs: Run[]) {
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tierOf(x)] = (tiers[tierOf(x)] ?? 0) + 1;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    medianTries: median(runs.map((x) => x.tries)),
    medianScore: median(runs.map((x) => x.score)),
    perfects: runs.filter((x) => x.perfect).length,
    tiers,
  };
}

function simulate(list: SimFile[], bot: Bot, seeds = SEEDS) {
  const runs: Run[] = [];
  for (const f of list) for (let s = 1; s <= seeds; s++) runs.push(run(f, bot, s * 7919 + f.subject.q));
  return summarize(runs);
}

// ------------------------------------------------------------- the targets

describe("difficulty", () => {
  const all = files();
  const random = simulate(all, randomBot);
  const naive = simulate(all, naiveBot);
  const skipper = simulate(all, skipperBot, 1);
  const strong = simulate(all, strongBot, 1);
  const typicalPlayer = simulate(all, typicalBot);
  const day = [all[0]!];
  console.log(`${all.length} files (today + ${all.length - 1} generated), ${PEOPLE.length} people in the pool`);
  console.table({ random, naive, skipper, strong, typical: typicalPlayer });
  console.table({
    "today: naive": simulate(day, naiveBot, 20),
    "today: skipper": simulate(day, skipperBot, 1),
    "today: strong": simulate(day, strongBot, 1),
    "today: typical": simulate(day, typicalBot, 20),
  });

  it("uses a valid fact file for today and enough generated ones", () => {
    expect(isValidPuzzle(today.puzzle)).toBe(true);
    expect(all.length).toBeGreaterThanOrEqual(GENERATED + 1);
  });
  it("random play rarely wins", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.05);
  });
  it("the naive heuristic often fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
  });
  it("peeking is necessary (pouncing blind is clearly worse)", () => {
    const muchLessWins = strong.winRate - skipper.winRate >= 0.25;
    const muchSlower = skipper.medianTries - strong.medianTries >= 2;
    expect(muchLessWins || muchSlower).toBe(true);
  });
  it("a strong player wins with lives to spare", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.99);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.perfects).toBeGreaterThan(0);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, strong, typicalPlayer].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
