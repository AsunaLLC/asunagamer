/**
 * Puzzle generator and bot players for Mewlingual's difficulty simulations (difficulty.test.ts,
 * levels.test.ts). DOM-free, test-only: the game never imports it.
 */
import { englishOrderGuess, qualityProblems } from "./content";
import { type Concept, type Gap, learn, readExamples, alignLexicon, write } from "./learn";
import {
  answerOf,
  CHECKS,
  ending,
  type Grammar,
  isEnding,
  isRight,
  isSolved,
  ORDERS,
  type Phrase,
  points,
  type Puzzle,
  puzzleProblem,
  resultOf,
  type Sentence,
  type State,
  statusOf,
  TARGET_COUNT,
  trayTiles,
  type Word,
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
export const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;
export function shuffle<T>(xs: readonly T[], r: Rand): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

// ---------------------------------------------------------------- generator

const NOUNS: [string, string][] = [
  ["dog", "dogs"], ["bird", "birds"], ["box", "boxes"], ["mouse", "mice"], ["moon", "moons"], ["sock", "socks"],
  ["cup", "cups"], ["frog", "frogs"], ["hat", "hats"], ["owl", "owls"], ["plant", "plants"], ["ball", "balls"],
];
const VERBS: [string, string, string, boolean][] = [
  ["chase", "chases", "chased", true], ["see", "sees", "saw", true], ["bite", "bites", "bit", true], ["push", "pushes", "pushed", true],
  ["sleep", "sleeps", "slept", false], ["sing", "sings", "sang", false], ["run", "runs", "ran", false], ["hide", "hides", "hid", false],
];
const ADJS = ["big", "small", "red", "loud", "old", "soft"];
const ONSETS = ["m", "n", "p", "pr", "f", "ff", "h", "s", "sh", "z", "r", "mr", "ny", "k", "t", "l", "w"];
const VOWELS = ["a", "e", "i", "o", "u", "ow", "ee", "oo", "ya"];
const CODAS = ["", "", "p", "k", "r", "sh", "s", "n", "f", "t"];

function root(r: Rand, taken: Set<string>): string {
  for (;;) {
    const w = (pick(ONSETS, r) + pick(VOWELS, r) + pick(CODAS, r)).slice(0, 6);
    if (w.length >= 2 && !taken.has(w)) {
      taken.add(w);
      return w;
    }
  }
}
function endingOf(r: Rand, taken: Set<string>): string {
  for (;;) {
    const e = (pick(["k", "sh", "ff", "m", "t", "z", "w", "r", "s", "n"], r) + pick(["a", "i", "o", "u", "ow", "e"], r)).slice(0, 3);
    if (!taken.has(e)) {
      taken.add(e);
      return e;
    }
  }
}

export interface GenOptions {
  examples?: number;
  /** Chance of each optional feature (plural, adjective, my, past, not) in a sentence. */
  density?: number;
  /** Fixed words and grammar (for writing levels); random otherwise. */
  words?: Word[];
  grammar?: Grammar;
}

function sentence(words: Word[], r: Rand, density: number): Sentence {
  const nouns = words.filter((w) => w.kind === "noun");
  const adjs = words.filter((w) => w.kind === "adj");
  const verb = pick(words.filter((w) => w.kind === "verb"), r);
  const phrase = (avoid?: string): Phrase => {
    const ph: Phrase = { noun: pick(nouns.filter((n) => n.cat !== avoid), r).cat };
    if (r() < density) ph.plural = true;
    if (r() < density * 0.6) ph.adj = pick(adjs, r).cat;
    if (r() < density * 0.4) ph.my = true;
    return ph;
  };
  const s: Sentence = { subject: phrase(), verb: verb.cat };
  if (verb.kind === "verb" && verb.object) s.object = phrase(s.subject.noun);
  if (r() < density) s.past = true;
  if (r() < density * 0.5) s.not = true;
  return s;
}

/** A random puzzle that passes the content gate (the same gate Mewtex's puzzles pass). */
export function generate(r: Rand, opts: GenOptions = {}): Puzzle {
  for (;;) {
    const taken = new Set<string>();
    const ends = new Set<string>();
    const words: Word[] = opts.words ?? [
      ...shuffle(NOUNS, r).slice(0, 4).map(([en, plural]) => ({ kind: "noun" as const, cat: root(r, taken), en, plural })),
      ...shuffle(VERBS.filter((v) => v[3]), r).slice(0, 2).map(([en, s, past, object]) => ({ kind: "verb" as const, cat: root(r, taken), en, s, past, object })),
      ...shuffle(VERBS.filter((v) => !v[3]), r).slice(0, 1).map(([en, s, past, object]) => ({ kind: "verb" as const, cat: root(r, taken), en, s, past, object })),
      ...shuffle(ADJS, r).slice(0, 2).map((en) => ({ kind: "adj" as const, cat: root(r, taken), en })),
    ];
    const marker = r();
    const grammar: Grammar = opts.grammar ?? {
      order: pick(ORDERS, r),
      adjective: r() < 0.5 ? "before" : "after",
      plural: endingOf(r, ends),
      past: endingOf(r, ends),
      subject: marker < 0.3 ? endingOf(r, ends) : null,
      object: marker > 0.5 ? endingOf(r, ends) : null,
      not: root(r, taken),
      notSide: r() < 0.5 ? "before" : "after",
      my: root(r, taken),
      mySide: r() < 0.5 ? "before" : "after",
    };
    const density = opts.density ?? 0.45;
    const n = opts.examples ?? 7;
    const examples = Array.from({ length: n }, () => sentence(words, r, density));
    const targets = Array.from({ length: TARGET_COUNT }, () => sentence(words, r, density));
    const p: Puzzle = { words, grammar, examples, targets, decoys: [] };
    const used = new Set(targets.flatMap((t) => answerOf(p, targets.indexOf(t))));
    const spare = words.map((w) => w.cat).filter((c) => !used.has(c));
    for (const w of [...words.map((x) => x.cat), grammar.not, grammar.my]) taken.add(w);
    p.decoys = [...shuffle(spare, r).slice(0, 2), root(r, taken), ending(endingOf(r, new Set([grammar.plural, grammar.past, grammar.subject ?? "", grammar.object ?? ""])))].filter((d) => !used.has(d));
    if (puzzleProblem(p) === null && qualityProblems(p).length === 0) return p;
  }
}

// ---------------------------------------------------------------- bots

/** A bot writes the lines it still needs, given how far it has got. */
export type Bot = (p: Puzzle, s: State, r: Rand) => string[][];

export interface Run {
  won: boolean;
  points: number;
  score: number;
  perfect: boolean;
  checks: number;
}

/** Play one puzzle with the real rules. A bot that resubmits the same lines still spends the check. */
export function play(p: Puzzle, bot: Bot, r: Rand): Run {
  let s: State = { lines: Array.from({ length: TARGET_COUNT }, () => []), checks: [] };
  while (statusOf(p, s) === "playing") {
    const lines = bot(p, s, r).map((l, t) => (isSolved(p, s, t) ? s.lines[t]! : l));
    s = { lines, checks: [...s.checks, lines.map((l) => [...l])] };
  }
  const res = resultOf(p, s)!;
  return { won: res.outcome === "won", points: points(p, s), score: res.score ?? 0, perfect: !!res.perfect, checks: s.checks.length };
}

/** Random tiles from the tray. */
export const randomBot: Bot = (p, _s, r) => {
  const tray = trayTiles(p);
  return p.targets.map(() => Array.from({ length: 3 + Math.floor(r() * 5) }, () => pick(tray, r)));
};

/** Lines up the words but keeps English word order and leaves endings off; later checks add the endings it can place. */
export const naiveBot: Bot = (p, s) => {
  const lex = alignLexicon(readExamples(p), null);
  const endingsFor = (t: Sentence) => {
    const out: string[] = [];
    const add = (c: Concept, on: boolean) => {
      const tile = lex.get(c);
      if (on && tile) out.push(tile);
    };
    add("#plural", !!t.subject.plural || !!t.object?.plural);
    add("#past", !!t.past);
    return out;
  };
  return p.targets.map((t) => {
    const base = englishOrderGuess(p, t);
    return s.checks.length === 0 ? base : [...base, ...endingsFor(t)];
  });
};

/**
 * Skips the grammar: knows every word and ending (a free glossary), never reads the examples'
 * order, and uses the checks to guess orders and sides instead.
 */
export const skipperBot: Bot = (p, s, r) => {
  const truth = learn(p);
  const blind = { ...truth, order: null, orders: [...ORDERS], adjective: null, notSide: null, mySide: null, myEdge: null, pluralFirst: null };
  return p.targets.map((t, i) => {
    const tried = new Set(s.checks.map((c) => c[i]!.join(" ")));
    for (let k = 0; k < 20; k++) {
      const { tokens } = write(p, blind, t, (_gap, options) => pick(options, r));
      if (!tried.has(tokens.join(" "))) return tokens;
    }
    return write(p, blind, t, (_gap, options) => pick(options, r)).tokens;
  });
};

/**
 * Reads like a person: studies `first` examples closely before the first check, then `more`
 * after each wrong one; guesses what it hasn't worked out, and also `slip`s on a tile now and then.
 */
export function readerBot(first: number, more: number, slip = 0, careful = false): Bot {
  const plans = new WeakMap<Puzzle, Sentence[]>();
  return (p, s, r) => {
    if (!plans.has(p) || s.checks.length === 0) plans.set(p, shuffle(p.examples, r));
    const order = plans.get(p)!;
    const seen = order.slice(0, first + more * s.checks.length);
    const h = learn(p, seen, careful ? null : r);
    const tray = trayTiles(p);
    const guess = <T>(gap: Gap, options: readonly T[]): T => {
      if (gap !== "lexicon") return pick(options, r);
      return pick(tray, r) as T;
    };
    return p.targets.map((t, i) => {
      const prev = s.checks.at(-1)?.[i];
      if (prev && isRight(p, i, prev)) return prev;
      let { tokens } = write(p, h, t, guess);
      if (slip > 0 && r() < slip) {
        // A slip: one ending missed or one word out of place.
        const j = Math.floor(r() * tokens.length);
        tokens = isEnding(tokens[j]!) ? tokens.filter((_, k) => k !== j) : [...tokens.slice(0, j), ...tokens.slice(j + 1), tokens[j]!];
      }
      return tokens;
    });
  };
}

/** Reads every example and never mixes up two words it can't tell apart. */
export const strongBot: Bot = readerBot(99, 0, 0, true);

export interface Summary {
  /** Cleared or better: at least one line right. */
  winRate: number;
  /** Good or better (score 60+, 6 points or more). */
  goodRate: number;
  /** Knocked off: no line right. */
  missedRate: number;
  perfectRate: number;
  medianPoints: number;
  tiers: Record<string, number>;
}

export function summarize(runs: Run[]): Summary {
  const pts = runs.map((x) => x.points).sort((a, b) => a - b);
  const tier = (x: Run) => (!x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared");
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    goodRate: runs.filter((x) => x.won && x.score >= 60).length / runs.length,
    missedRate: runs.filter((x) => !x.won).length / runs.length,
    perfectRate: runs.filter((x) => x.perfect).length / runs.length,
    medianPoints: pts[Math.floor(pts.length / 2)]!,
    tiers,
  };
}

export { CHECKS };
