/**
 * A reader of Mewlingual's examples: what a player can work out from the lines they read.
 * DOM-free. The content gate uses it to prove every answer can be inferred, and the
 * difficulty bots use it to play like readers of different care.
 *
 * The reader sees each example's cat-language tiles and its English line. From the
 * English it knows the meaning: which words, who does what to whom, plural, past,
 * not and my. It never sees the grammar or the word list.
 */
import { catTokens, isEnding, ORDERS, type Order, type Puzzle, type Sentence, type Side, type Word } from "./language";

/** A meaning a reader can spot in an English line. Words go by their English; the rest are features. */
export type Concept = string;
const PL = "#plural";
const PAST = "#past";
const SUBJ = "#subject";
const OBJ = "#object";
const NOT = "#not";
const MY = "#my";

/** Endings carry features; separate words carry words, "not" and "my". */
const ENDING_CONCEPTS = [PL, PAST, SUBJ, OBJ];

export interface Reading {
  /** The English concepts in one example, and its cat tiles. */
  concepts: Set<Concept>;
  tokens: string[];
  sentence: Sentence;
}

/** What a reader believes. `null` means it could not tell from what it read. */
export interface Hypothesis {
  /** Concept → tile. Missing: not worked out. Mapped to "" : it has no tile (e.g. no subject marker). */
  lexicon: Map<Concept, string>;
  order: Order | null;
  /** Orders still consistent with what was read (for guessing). */
  orders: Order[];
  adjective: Side | null;
  notSide: Side | null;
  mySide: Side | null;
  /** "my" at the edge of the phrase (true) or right next to the noun (false). */
  myEdge: boolean | null;
  /** The plural ending comes before a subject/object ending. */
  pluralFirst: boolean | null;
}

const wordConcept = (words: Map<string, Word>, cat: string) => `w:${words.get(cat)!.en}`;

/** The concepts a reader sees in a sentence's English. */
export function conceptsOf(p: Puzzle, s: Sentence): Set<Concept> {
  const words = new Map(p.words.map((w) => [w.cat, w]));
  const c = new Set<Concept>([SUBJ, wordConcept(words, s.verb), wordConcept(words, s.subject.noun)]);
  for (const ph of s.object ? [s.subject, s.object] : [s.subject]) {
    c.add(wordConcept(words, ph.noun));
    if (ph.adj) c.add(wordConcept(words, ph.adj));
    if (ph.plural) c.add(PL);
    if (ph.my) c.add(MY);
  }
  if (s.object) c.add(OBJ);
  if (s.past) c.add(PAST);
  if (s.not) c.add(NOT);
  return c;
}

export function readExamples(p: Puzzle, examples: readonly Sentence[] = p.examples): Reading[] {
  return examples.map((s) => ({ concepts: conceptsOf(p, s), tokens: catTokens(p.grammar, s), sentence: s }));
}

const key = (xs: boolean[]) => xs.map((x) => (x ? "1" : "0")).join("");

/**
 * Line up tiles with meanings: a tile and a meaning that turn up in exactly the same
 * lines belong together. `rand` breaks ties when two tiles fit one meaning (null: leave it unknown).
 */
export function alignLexicon(readings: readonly Reading[], rand: (() => number) | null): Map<Concept, string> {
  const concepts = new Set(readings.flatMap((r) => [...r.concepts]));
  const tokens = new Set(readings.flatMap((r) => r.tokens));
  const sig = (has: (r: Reading) => boolean) => key(readings.map(has));
  const tokenSig = new Map([...tokens].map((t) => [t, sig((r) => r.tokens.includes(t))]));
  const lex = new Map<Concept, string>();
  const taken = new Set<string>();
  for (const c of concepts) {
    const wantEnding = ENDING_CONCEPTS.includes(c);
    const s = sig((r) => r.concepts.has(c));
    const fits = [...tokens].filter((t) => isEnding(t) === wantEnding && tokenSig.get(t) === s && !taken.has(t));
    if (fits.length === 1) {
      lex.set(c, fits[0]!);
      taken.add(fits[0]!);
    } else if (fits.length === 0 && (c === SUBJ || c === OBJ)) lex.set(c, ""); // no marker in this language
    else if (fits.length > 1 && rand) {
      const t = fits[Math.floor(rand() * fits.length)]!;
      lex.set(c, t);
      taken.add(t);
    }
  }
  return lex;
}

/** Work out the grammar from the readings, given a lexicon. */
export function readGrammar(p: Puzzle, readings: readonly Reading[], lex: Map<Concept, string>): Hypothesis {
  const words = new Map(p.words.map((w) => [w.cat, w]));
  const tileOf = (cat: string) => lex.get(wordConcept(words, cat));
  const sides = { adjective: new Set<Side>(), notSide: new Set<Side>(), mySide: new Set<Side>() };
  const edge = new Set<boolean>();
  const pluralFirst = new Set<boolean>();
  let orders = [...ORDERS] as Order[];
  for (const r of readings) {
    const s = r.sentence;
    const at = (t: string | undefined) => (t ? r.tokens.indexOf(t) : -1);
    const v = at(tileOf(s.verb));
    const sub = at(tileOf(s.subject.noun));
    const obj = s.object ? at(tileOf(s.object.noun)) : -1;
    if (v >= 0 && sub >= 0) {
      orders = orders.filter((o) => (o.indexOf("S") < o.indexOf("V")) === sub < v);
      if (s.object && obj >= 0) orders = orders.filter((o) => (o.indexOf("O") < o.indexOf("V")) === obj < v && (o.indexOf("S") < o.indexOf("O")) === sub < obj);
    }
    const not = s.not ? at(lex.get(NOT)) : -1;
    if (not >= 0 && v >= 0) sides.notSide.add(not < v ? "before" : "after");
    for (const ph of s.object ? [s.subject, s.object] : [s.subject]) {
      const n = at(tileOf(ph.noun));
      if (n < 0) continue;
      const a = ph.adj ? at(tileOf(ph.adj)) : -1;
      if (a >= 0) sides.adjective.add(a < n ? "before" : "after");
      const myTile = lex.get(MY);
      // The "my" nearest this noun.
      const m = !ph.my || !myTile ? -1 : r.tokens.reduce((best, t, i) => (t === myTile && (best < 0 || Math.abs(i - n) < Math.abs(best - n)) ? i : best), -1);
      if (m >= 0) {
        sides.mySide.add(m < n ? "before" : "after");
        if (a >= 0) edge.add(m < n ? m < a : m > a);
      }
      // The noun's own endings, in the order they follow it.
      const after: string[] = [];
      for (let i = n + 1; i < r.tokens.length && isEnding(r.tokens[i]!); i++) after.push(r.tokens[i]!);
      const pl = lex.get(PL);
      const mark = lex.get(ph === s.subject ? SUBJ : OBJ);
      if (pl && mark && after.includes(pl) && after.includes(mark)) pluralFirst.add(after.indexOf(pl) < after.indexOf(mark));
    }
  }
  const one = <T>(set: Set<T>): T | null => (set.size === 1 ? [...set][0]! : null);
  // Contradictions (from a word lined up wrongly) leave the order open.
  if (orders.length === 0) orders = [...ORDERS];
  return {
    lexicon: lex,
    order: orders.length === 1 ? orders[0]! : null,
    orders,
    adjective: one(sides.adjective),
    notSide: one(sides.notSide),
    mySide: one(sides.mySide),
    myEdge: one(edge),
    pluralFirst: one(pluralFirst),
  };
}

/** Read every example (or a chosen few) carefully. */
export function learn(p: Puzzle, examples: readonly Sentence[] = p.examples, rand: (() => number) | null = null): Hypothesis {
  const readings = readExamples(p, examples);
  return readGrammar(p, readings, alignLexicon(readings, rand));
}

export type Gap = "lexicon" | "order" | "adjective" | "notSide" | "mySide" | "myEdge" | "pluralFirst";

/**
 * Write a target with a hypothesis. Each thing the hypothesis doesn't know is filled by `guess`,
 * which gets what is missing and its options; with no `guess`, a missing piece returns the gaps instead.
 */
export function write(
  p: Puzzle,
  h: Hypothesis,
  s: Sentence,
  guess?: <T>(gap: Gap, options: readonly T[], concept?: Concept) => T,
): { tokens: string[]; gaps: Gap[] } {
  const words = new Map(p.words.map((w) => [w.cat, w]));
  const gaps: Gap[] = [];
  function need<T>(gap: Gap, known: T | null, options: readonly T[], concept?: Concept): T {
    if (known !== null) return known;
    gaps.push(gap);
    return guess ? guess(gap, options, concept) : options[0]!;
  }
  const tile = (c: Concept): string => {
    const t = h.lexicon.get(c);
    return t !== undefined ? t : need<string>("lexicon", null, [""], c);
  };
  const phrase = (ph: Sentence["subject"], role: "subject" | "object") => {
    const n = tile(wordConcept(words, ph.noun));
    const ends = [];
    const pl = ph.plural ? tile(PL) : "";
    const mark = tile(role === "subject" ? SUBJ : OBJ);
    if (pl && mark) ends.push(...(need("pluralFirst", h.pluralFirst, [true, false]) ? [pl, mark] : [mark, pl]));
    else ends.push(...[pl, mark].filter(Boolean));
    let core = [n, ...ends];
    let adj: string | null = null;
    if (ph.adj) {
      adj = tile(wordConcept(words, ph.adj));
      core = need("adjective", h.adjective, ["before", "after"] as Side[]) === "before" ? [adj, ...core] : [...core, adj];
    }
    if (!ph.my) return core;
    const my = tile(MY);
    const side = need("mySide", h.mySide, ["before", "after"] as Side[]);
    const atEdge = adj === null ? true : need("myEdge", h.myEdge, [true, false]);
    if (atEdge) return side === "before" ? [my, ...core] : [...core, my];
    // Right next to the noun and its endings.
    const nounAt = core.indexOf(n);
    const out = [...core];
    out.splice(side === "before" ? nounAt : nounAt + 1 + ends.length, 0, my);
    return out;
  };
  const v = [tile(wordConcept(words, s.verb))];
  if (s.past) v.push(tile(PAST));
  const vp = s.not ? (need("notSide", h.notSide, ["before", "after"] as Side[]) === "before" ? [tile(NOT), ...v] : [...v, tile(NOT)]) : v;
  const parts = { S: phrase(s.subject, "subject"), V: vp, O: s.object ? phrase(s.object, "object") : [] };
  const order = need("order", h.order, h.orders.length ? h.orders : ORDERS);
  const tokens = [...order].flatMap((k) => parts[k as "S" | "V" | "O"]).filter(Boolean);
  return { tokens, gaps };
}
