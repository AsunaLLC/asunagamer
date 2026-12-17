/**
 * Bot players for difficulty simulations. DOM-free and never imported by the
 * game bundle; `difficulty.test.ts` drives them against the real rules.
 *
 * Bots reason over a space of "rules a player would guess": one attribute
 * (e.g. "not triangles"), two attributes joined by and/or, and three
 * attributes in the four and/or shapes. Each rule's prior is 1 / (rules of its
 * size), so simple rules are favoured the way people favour them.
 */
import {
  type Action,
  allTiles,
  COLORS,
  COUNTS,
  FILLS,
  isTestable,
  matches,
  isRightSort,
  MYSTERY_COUNT,
  type Puzzle,
  resultOf,
  type Rule,
  SHAPES,
  type State,
  statusOf,
  type Tile,
  tileKey,
  triesUsed,
} from "./logic";

export type Rand = () => number;

/** Small seeded PRNG so runs are reproducible. */
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;

const TILES = allTiles();
const INDEX = new Map(TILES.map((t, i) => [tileKey(t), i]));
const indexOf = (t: Tile) => INDEX.get(tileKey(t))!;

/** Non-empty proper subsets, as atoms like { attr: "shape", in: ["circle", "square"] }. */
function atoms(): Rule[][] {
  const subsets = <T>(values: readonly T[]) => {
    const out: T[][] = [];
    for (let m = 1; m < (1 << values.length) - 1; m++) out.push(values.filter((_, i) => m & (1 << i)));
    return out;
  };
  return [
    subsets(SHAPES).map((v): Rule => ({ attr: "shape", in: v })),
    subsets(COLORS).map((v): Rule => ({ attr: "color", in: v })),
    subsets(COUNTS).map((v): Rule => ({ attr: "count", in: v })),
    subsets(FILLS).map((v): Rule => ({ attr: "fill", in: v })),
  ];
}

export interface Hypothesis {
  rule: Rule;
  size: 1 | 2 | 3;
  /** Whether each of the 54 tiles follows it, by allTiles() index. */
  truth: boolean[];
  prior: number;
}

let cached: Hypothesis[] | null = null;

/** Every distinct rule a player might guess, simplest form kept. */
export function hypotheses(): Hypothesis[] {
  if (cached) return cached;
  const byAttr = atoms();
  const rules: { rule: Rule; size: 1 | 2 | 3 }[] = byAttr.flat().map((rule) => ({ rule, size: 1 }));
  for (let a = 0; a < 4; a++)
    for (let b = a + 1; b < 4; b++)
      for (const x of byAttr[a]!)
        for (const y of byAttr[b]!) rules.push({ rule: { all: [x, y] }, size: 2 }, { rule: { any: [x, y] }, size: 2 });
  for (let a = 0; a < 4; a++)
    for (let b = a + 1; b < 4; b++)
      for (let c = b + 1; c < 4; c++)
        for (const x of byAttr[a]!)
          for (const y of byAttr[b]!)
            for (const z of byAttr[c]!) {
              rules.push({ rule: { all: [x, y, z] }, size: 3 }, { rule: { any: [x, y, z] }, size: 3 });
              for (const [p, q, s] of [[x, y, z], [y, x, z], [z, x, y]] as const) {
                rules.push({ rule: { all: [p, { any: [q, s] }] }, size: 3 }, { rule: { any: [p, { all: [q, s] }] }, size: 3 });
              }
            }
  const seen = new Map<string, Hypothesis>();
  for (const { rule, size } of rules) {
    const truth = TILES.map((t) => matches(rule, t));
    const key = truth.map(Number).join("");
    if (truth.every(Boolean) || !truth.some(Boolean) || seen.has(key)) continue;
    seen.set(key, { rule, size, truth, prior: 0 });
  }
  const all = [...seen.values()];
  for (const size of [1, 2, 3] as const) {
    const group = all.filter((h) => h.size === size);
    for (const h of group) h.prior = 1 / group.length;
  }
  cached = all;
  return all;
}

/** What a player knows: every tile's verdict seen so far, and every sort's count. */
function evidence(puzzle: Puzzle, state: State) {
  const known: [number, boolean][] = [
    ...puzzle.follows.map((t): [number, boolean] => [indexOf(t), true]),
    ...puzzle.breaks.map((t): [number, boolean] => [indexOf(t), false]),
  ];
  // A sort only says right or wrong, so a wrong one rules out exactly that sort.
  const wrongSorts: number[] = [];
  for (const a of state.actions) {
    if (a.kind === "test") known.push([indexOf(a.tile), matches(puzzle.rule, a.tile)]);
    else if (!isRightSort(puzzle, a.verdicts)) wrongSorts.push(verdictBits(a.verdicts));
  }
  return { known, wrongSorts };
}

const verdictBits = (v: boolean[]) => v.reduce((bits, x, i) => bits | (x ? 1 << i : 0), 0);
const bitsVerdicts = (bits: number) => Array.from({ length: MYSTERY_COUNT }, (_, i) => !!(bits & (1 << i)));

/** How a hypothesis sorts the mystery tiles, as six bits. */
function mysteryClass(puzzle: Puzzle, h: Hypothesis): number {
  return puzzle.mystery.reduce((bits, t, i) => bits | (h.truth[indexOf(t)] ? 1 << i : 0), 0);
}

interface Belief {
  live: { h: Hypothesis; cls: number }[];
  mass: Map<number, number>;
  total: number;
}

/** The rules still consistent with everything seen, grouped by how they sort the mystery tiles. */
export function belief(puzzle: Puzzle, state: State, maxSize: 1 | 2 | 3 = 3): Belief {
  const { known, wrongSorts } = evidence(puzzle, state);
  const live: Belief["live"] = [];
  const mass = new Map<number, number>();
  let total = 0;
  for (const h of hypotheses()) {
    if (h.size > maxSize) continue;
    if (!known.every(([i, v]) => h.truth[i] === v)) continue;
    const cls = mysteryClass(puzzle, h);
    if (wrongSorts.includes(cls)) continue;
    live.push({ h, cls });
    mass.set(cls, (mass.get(cls) ?? 0) + h.prior);
    total += h.prior;
  }
  // Out of simple ideas: widen the search to every rule.
  return total === 0 && maxSize < 3 ? belief(puzzle, state, 3) : { live, mass, total };
}

function topClass(b: Belief, r: Rand): number | null {
  let best: number[] = [];
  let bestMass = -1;
  for (const [cls, m] of b.mass) {
    if (m > bestMass + 1e-12) {
      best = [cls];
      bestMass = m;
    } else if (Math.abs(m - bestMass) <= 1e-12) best.push(cls);
  }
  return best.length ? pick(best, r) : null;
}

const testable = (puzzle: Puzzle, state: State) => TILES.filter((t) => isTestable(puzzle, state, t) === "ok");
const sort = (bits: number): Action => ({ kind: "sort", verdicts: bitsVerdicts(bits) });

export type Bot = (puzzle: Puzzle, r: Rand, maxTries: number) => (state: State) => Action;

/** Random: a coin flip between testing any legal tile and submitting any sort. */
export const randomBot: Bot = (puzzle, r) => (state) => {
  const tiles = testable(puzzle, state);
  if (tiles.length && r() < 0.5) return { kind: "test", tile: pick(tiles, r) };
  return sort(Math.floor(r() * 64));
};

/**
 * Naive: pokes at two random tiles, then sorts each mystery tile like the
 * evidence tile it most resembles (most attributes in common). It never forms
 * a rule and learns nothing from a wrong sort, so it just reshuffles ties.
 */
export const naiveBot: Bot = (puzzle, r) => (state) => {
  const tests = state.actions.filter((a) => a.kind === "test").length;
  const tiles = testable(puzzle, state);
  if (tests < 2 && tiles.length) return { kind: "test", tile: pick(tiles, r) };
  const { known } = evidence(puzzle, state);
  const same = (a: Tile, b: Tile) => +(a.shape === b.shape) + +(a.color === b.color) + +(a.count === b.count) + +(a.fill === b.fill);
  return {
    kind: "sort",
    verdicts: puzzle.mystery.map((m) => {
      let best = -1;
      let votes: boolean[] = [];
      for (const [i, v] of known) {
        const s = same(m, TILES[i]!);
        if (s > best) {
          best = s;
          votes = [v];
        } else if (s === best) votes.push(v);
      }
      const yes = votes.filter(Boolean).length;
      return yes * 2 === votes.length ? r() < 0.5 : yes * 2 > votes.length;
    }),
  };
};

/** Mechanic-skipper: reasons well about the rule but never tests; each sort is the likeliest one left. */
export const skipperBot: Bot = (puzzle, r) => (state) => sort(topClass(belief(puzzle, state), r) ?? 0);

/** How sure a thinking bot must be before it sorts instead of paying for a test. */
export const SORT_CONFIDENCE = 0.8;

/**
 * Strong: tests the tile that tells it the most about the sort (largest
 * expected drop in uncertainty over the rules still in play), and sorts once
 * one sort is at least 80% likely, when no test would help, or on its last try.
 */
export const strongBot: Bot = (puzzle, r, maxTries) => thinker(puzzle, r, maxTries, 3, SORT_CONFIDENCE, 1);

/**
 * Intuitive: a good human-like player. It only entertains rules about one or
 * two features until the evidence rules them all out, picks one of its three
 * most informative tests, and sorts once it feels 60–90% sure (drawn per game).
 */
export const intuitiveBot: Bot = (puzzle, r, maxTries) => thinker(puzzle, r, maxTries, 2, 0.6 + 0.3 * r(), 3);

/** Uncertainty (in bits) about which sort is right, given class masses. */
function entropy(masses: Iterable<number>, total: number): number {
  let h = 0;
  for (const m of masses) if (m > 0) h -= (m / total) * Math.log2(m / total);
  return h;
}

const thinker = (puzzle: Puzzle, r: Rand, maxTries: number, maxSize: 1 | 2 | 3, confidence: number, choices: number) => (state: State): Action => {
  const b = belief(puzzle, state, maxSize);
  const top = topClass(b, r) ?? 0;
  const sure = (b.mass.get(top) ?? 0) / b.total;
  const left = maxTries - triesUsed(state, puzzle);
  const tiles = testable(puzzle, state);
  if (sure >= confidence || left <= 1 || !tiles.length) return sort(top);
  const now = entropy(b.mass.values(), b.total);
  const scored: [Tile, number][] = [];
  for (const t of tiles) {
    const i = indexOf(t);
    const split = [new Map<number, number>(), new Map<number, number>()];
    for (const { h, cls } of b.live) {
      const side = split[+h.truth[i]!]!;
      side.set(cls, (side.get(cls) ?? 0) + h.prior);
    }
    let after = 0;
    for (const side of split) {
      let m = 0;
      for (const v of side.values()) m += v;
      if (m > 0) after += (m / b.total) * entropy(side.values(), m);
    }
    scored.push([t, after]);
  }
  // The best few distinct levels of usefulness; ties within a level are picked at random.
  const levels = [...new Set(scored.map(([, a]) => Math.round(a * 1e6)))].sort((x, y) => x - y).slice(0, choices);
  const bestAfter = levels[0]! / 1e6;
  if (bestAfter >= now - 1e-6) return sort(top);
  const level = pick(levels.filter((l) => l / 1e6 < now - 1e-6), r);
  return { kind: "test", tile: pick(scored.filter(([, a]) => Math.round(a * 1e6) === level).map(([t]) => t), r) };
};

export interface Run {
  won: boolean;
  tries: number;
  tests: number;
  score: number;
  perfect: boolean;
}

export function play(puzzle: Puzzle, bot: Bot, r: Rand, maxTries: number): Run {
  const state: State = { actions: [] };
  const next = bot(puzzle, r, maxTries);
  while (statusOf(state, puzzle, maxTries) === "playing") state.actions.push(next(state));
  const result = resultOf(state, puzzle, maxTries);
  return {
    won: result.outcome === "won",
    tries: result.tries,
    tests: state.actions.filter((a) => a.kind === "test").length,
    score: result.score ?? 0,
    perfect: !!result.perfect,
  };
}

export type Tier = "purrfect" | "great" | "good" | "cleared" | "missed";

export interface Summary {
  winRate: number;
  medianTries: number;
  medianScore: number;
  perfectRate: number;
  tiers: Partial<Record<Tier, number>>;
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

export function tierOf(x: Run): Tier {
  if (!x.won) return "missed";
  if (x.perfect || x.score === 100) return "purrfect";
  return x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
}

export function simulate(puzzle: Puzzle, bot: Bot, runs: number, seed: number, maxTries: number): Summary {
  const r = rng(seed);
  const results = Array.from({ length: runs }, () => play(puzzle, bot, r, maxTries));
  const tiers: Summary["tiers"] = {};
  for (const x of results) tiers[tierOf(x)] = (tiers[tierOf(x)] ?? 0) + 1;
  return {
    winRate: results.filter((x) => x.won).length / runs,
    medianTries: median(results.map((x) => x.tries)),
    medianScore: median(results.map((x) => x.score)),
    perfectRate: results.filter((x) => x.perfect).length / runs,
    tiers,
  };
}

export const BOTS = { random: randomBot, naive: naiveBot, skipper: skipperBot, intuitive: intuitiveBot, strong: strongBot } as const;
