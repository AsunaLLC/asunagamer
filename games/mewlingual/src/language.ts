/**
 * Mewlingual's made-up languages. DOM-free: the game, the content checks and the bots share it.
 *
 * A puzzle is a tiny grammar plus a word list, and sentences written as meanings
 * (who does what to whom, plural, past, not, my, an adjective). Both the cat-language
 * line and the English line are generated from the meaning, so an example can never
 * disagree with its own translation.
 */

export const ORDERS = ["SVO", "SOV", "VSO", "VOS", "OSV", "OVS"] as const;
export type Order = (typeof ORDERS)[number];
export type Side = "before" | "after";

export interface Noun {
  kind: "noun";
  /** The cat-language root. */
  cat: string;
  /** English singular and plural. */
  en: string;
  plural: string;
}

export interface Verb {
  kind: "verb";
  cat: string;
  /** English base form ("chase"), third person present ("chases") and past ("chased"). */
  en: string;
  s: string;
  past: string;
  /** Whether it takes an object ("chase the mouse") or not ("sleep"). */
  object: boolean;
}

export interface Adjective {
  kind: "adj";
  cat: string;
  en: string;
}

export type Word = Noun | Verb | Adjective;

export interface Grammar {
  /** Where subject, verb and object go. Without an object, subject and verb keep their order. */
  order: Order;
  /** Adjectives before or after their noun. */
  adjective: Side;
  /** Endings (no hyphen): plural on nouns, past on verbs, and optional subject/object markers on nouns (after the plural). */
  plural: string;
  past: string;
  subject: string | null;
  object: string | null;
  /** The word for "not", just before or after the verb. */
  not: string;
  notSide: Side;
  /** The word for "my", at the start or end of its noun's phrase. */
  my: string;
  mySide: Side;
}

export interface Phrase {
  /** A noun's cat root. */
  noun: string;
  plural?: boolean;
  /** An adjective's cat root. */
  adj?: string;
  my?: boolean;
}

export interface Sentence {
  subject: Phrase;
  /** A verb's cat root. */
  verb: string;
  object?: Phrase;
  past?: boolean;
  not?: boolean;
}

export interface Puzzle {
  words: Word[];
  grammar: Grammar;
  /** The translated lines the player reads. */
  examples: Sentence[];
  /** The English lines the player translates. */
  targets: Sentence[];
  /** Extra tiles that belong in no answer: roots or endings (endings start with "-"). */
  decoys: string[];
}

export const MIN_EXAMPLES = 5;
export const MAX_EXAMPLES = 8;
export const TARGET_COUNT = 4;
export const MIN_DECOYS = 2;
export const MAX_DECOYS = 6;

const ROOT = /^[a-z]{2,6}$/;
const ENDING = /^[a-z]{1,3}$/;
const ENGLISH = /^[a-z][a-z' -]{0,18}[a-z]$/;

/** Is this tile an ending ("-ka") rather than a word? */
export const isEnding = (token: string) => token.startsWith("-");
export const ending = (e: string) => `-${e}`;

// ---------------------------------------------------------------- rendering

function lexicon(p: Pick<Puzzle, "words">) {
  return new Map(p.words.map((w) => [w.cat, w]));
}

/** The cat-language tiles for one phrase. */
export function phraseTokens(g: Grammar, ph: Phrase, role: "subject" | "object"): string[] {
  const core = [ph.noun];
  if (ph.plural) core.push(ending(g.plural));
  const mark = role === "subject" ? g.subject : g.object;
  if (mark) core.push(ending(mark));
  const withAdj = ph.adj === undefined ? core : g.adjective === "before" ? [ph.adj, ...core] : [...core, ph.adj];
  return ph.my ? (g.mySide === "before" ? [g.my, ...withAdj] : [...withAdj, g.my]) : withAdj;
}

/** The cat-language tiles for a sentence, in order: the answer to a target. */
export function catTokens(g: Grammar, s: Sentence): string[] {
  const verb = [s.verb];
  if (s.past) verb.push(ending(g.past));
  const vp = s.not ? (g.notSide === "before" ? [g.not, ...verb] : [...verb, g.not]) : verb;
  const parts: Record<"S" | "V" | "O", string[]> = {
    S: phraseTokens(g, s.subject, "subject"),
    V: vp,
    O: s.object ? phraseTokens(g, s.object, "object") : [],
  };
  return [...g.order].flatMap((k) => parts[k as "S" | "V" | "O"]);
}

/** Tiles joined into written words: endings stick to the word before them ("nyap-ka-ow"). */
export function catWords(tokens: readonly string[]): string[] {
  const out: string[] = [];
  for (const t of tokens) {
    if (isEnding(t) && out.length) out[out.length - 1] += t;
    else out.push(t);
  }
  return out;
}

function englishPhrase(p: Pick<Puzzle, "words">, ph: Phrase): string {
  const lex = lexicon(p);
  const noun = lex.get(ph.noun) as Noun;
  const adj = ph.adj === undefined ? null : (lex.get(ph.adj) as Adjective);
  return [ph.my ? "my" : "the", adj?.en, ph.plural ? noun.plural : noun.en].filter(Boolean).join(" ");
}

/** The English line for a sentence ("The big dogs did not chase my mouse."). */
export function english(p: Pick<Puzzle, "words">, s: Sentence): string {
  const verb = lexicon(p).get(s.verb) as Verb;
  const many = !!s.subject.plural;
  const vp = s.not
    ? `${s.past ? "did" : many ? "do" : "does"} not ${verb.en}`
    : s.past
      ? verb.past
      : many
        ? verb.en
        : verb.s;
  const text = [englishPhrase(p, s.subject), vp, s.object ? englishPhrase(p, s.object) : ""].filter(Boolean).join(" ");
  return `${text[0]!.toUpperCase()}${text.slice(1)}.`;
}

/** Every distinct tile a puzzle's answers use. */
export function answerTiles(p: Puzzle): string[] {
  return [...new Set(p.targets.flatMap((t) => catTokens(p.grammar, t)))];
}

/** The tray: every answer tile plus the decoys, words first, then endings, each alphabetical (never in answer order). */
export function trayTiles(p: Puzzle): string[] {
  const all = [...new Set([...answerTiles(p), ...p.decoys])];
  const words = all.filter((t) => !isEnding(t)).sort();
  const endings = all.filter(isEnding).sort();
  return [...words, ...endings];
}

/** Plain-English notes on the grammar, for the results review. */
export function grammarNotes(p: Puzzle): string[] {
  const g = p.grammar;
  const name = { S: "who does it", V: "the action", O: "who it's done to" } as const;
  const order = [...g.order].map((k) => name[k as "S" | "V" | "O"]).join(", then ");
  const notes = [
    `Word order: ${order}.`,
    `Adjectives go ${g.adjective} their noun.`,
    `${ending(g.plural)} makes a noun plural.`,
    `${ending(g.past)} puts the action in the past.`,
  ];
  if (g.subject) notes.push(`${ending(g.subject)} marks who does it.`);
  if (g.object) notes.push(`${ending(g.object)} marks who it's done to.`);
  notes.push(`${g.not} means not, just ${g.notSide} the action.`);
  notes.push(`${g.my} means my, at the ${g.mySide === "before" ? "start" : "end"} of its phrase.`);
  return notes;
}

// ---------------------------------------------------------------- validation

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === "string";

function wordProblem(w: unknown): string | null {
  if (!isObj(w)) return "a word is not an object";
  if (!isStr(w.cat) || !ROOT.test(w.cat)) return `word root ${String(w.cat)} must be 2-6 lowercase letters`;
  if (!isStr(w.en) || !ENGLISH.test(w.en)) return `word ${w.cat} needs plain lowercase English`;
  if (w.kind === "noun") return isStr(w.plural) && ENGLISH.test(w.plural) ? null : `noun ${w.cat} needs an English plural`;
  if (w.kind === "verb") {
    if (!isStr(w.s) || !ENGLISH.test(w.s) || !isStr(w.past) || !ENGLISH.test(w.past)) return `verb ${w.cat} needs English s and past forms`;
    return typeof w.object === "boolean" ? null : `verb ${w.cat} needs object: true or false`;
  }
  if (w.kind === "adj") return null;
  return `word ${w.cat} has an unknown kind`;
}

const isSide = (x: unknown): x is Side => x === "before" || x === "after";

function grammarProblem(g: unknown): string | null {
  if (!isObj(g)) return "grammar missing";
  if (!ORDERS.includes(g.order as Order)) return "grammar.order must be one of SVO, SOV, VSO, VOS, OSV, OVS";
  if (!isSide(g.adjective) || !isSide(g.notSide) || !isSide(g.mySide)) return "grammar sides must be before or after";
  for (const k of ["plural", "past"] as const) if (!isStr(g[k]) || !ENDING.test(g[k])) return `grammar.${k} must be a 1-3 letter ending`;
  for (const k of ["subject", "object"] as const)
    if (g[k] !== null && (!isStr(g[k]) || !ENDING.test(g[k]))) return `grammar.${k} must be null or a 1-3 letter ending`;
  for (const k of ["not", "my"] as const) if (!isStr(g[k]) || !ROOT.test(g[k])) return `grammar.${k} must be a 2-6 letter word`;
  return null;
}

function phraseProblem(ph: unknown, lex: Map<string, Word>): string | null {
  if (!isObj(ph)) return "a phrase is missing";
  if (!isStr(ph.noun) || lex.get(ph.noun)?.kind !== "noun") return `${String(ph.noun)} is not a noun`;
  if (ph.adj !== undefined && (!isStr(ph.adj) || lex.get(ph.adj)?.kind !== "adj")) return `${String(ph.adj)} is not an adjective`;
  for (const k of ["plural", "my"] as const) if (ph[k] !== undefined && typeof ph[k] !== "boolean") return `phrase ${k} must be true or false`;
  return null;
}

function sentenceProblem(s: unknown, lex: Map<string, Word>): string | null {
  if (!isObj(s)) return "a sentence is not an object";
  const v = isStr(s.verb) ? lex.get(s.verb) : undefined;
  if (!v || v.kind !== "verb") return `${String(s.verb)} is not a verb`;
  const sub = phraseProblem(s.subject, lex);
  if (sub) return sub;
  if (v.object !== (s.object !== undefined)) return `${v.cat} ${v.object ? "needs" : "takes no"} object`;
  if (s.object !== undefined) {
    const ob = phraseProblem(s.object, lex);
    if (ob) return ob;
    if ((s.object as Phrase).noun === (s.subject as Phrase).noun) return "subject and object must be different nouns";
  }
  for (const k of ["past", "not"] as const) if (s[k] !== undefined && typeof s[k] !== "boolean") return `sentence ${k} must be true or false`;
  return null;
}

/** Why a payload is malformed, or null when it is a well-formed puzzle. Fairness is `qualityProblems` (content.ts). */
export function puzzleProblem(raw: unknown): string | null {
  if (!isObj(raw)) return "puzzle is not an object";
  if (!Array.isArray(raw.words) || raw.words.length < 4 || raw.words.length > 24) return "words: 4 to 24";
  for (const w of raw.words) {
    const p = wordProblem(w);
    if (p) return p;
  }
  const words = raw.words as Word[];
  const g = grammarProblem(raw.grammar);
  if (g) return g;
  const grammar = raw.grammar as Grammar;
  const roots = [...words.map((w) => w.cat), grammar.not, grammar.my];
  if (new Set(roots).size !== roots.length) return "every root, not and my must differ";
  const ends = [grammar.plural, grammar.past, grammar.subject, grammar.object].filter((e): e is string => e !== null);
  if (new Set(ends).size !== ends.length) return "every ending must differ";
  const ens = words.flatMap((w) => (w.kind === "noun" ? [w.en, w.plural] : w.kind === "verb" ? [w.en] : [w.en]));
  if (new Set(ens).size !== ens.length) return "every English word must differ";
  const lex = new Map(words.map((w) => [w.cat, w]));
  if (!Array.isArray(raw.examples) || raw.examples.length < MIN_EXAMPLES || raw.examples.length > MAX_EXAMPLES)
    return `examples: ${MIN_EXAMPLES} to ${MAX_EXAMPLES}`;
  if (!Array.isArray(raw.targets) || raw.targets.length !== TARGET_COUNT) return `targets: exactly ${TARGET_COUNT}`;
  for (const s of [...raw.examples, ...raw.targets]) {
    const p = sentenceProblem(s, lex);
    if (p) return p;
  }
  const puzzle = raw as unknown as Puzzle;
  const lines = [...puzzle.examples, ...puzzle.targets].map((s) => catTokens(grammar, s).join(" "));
  if (new Set(lines).size !== lines.length) return "every sentence must differ";
  if (!Array.isArray(raw.decoys) || raw.decoys.length < MIN_DECOYS || raw.decoys.length > MAX_DECOYS) return `decoys: ${MIN_DECOYS} to ${MAX_DECOYS}`;
  const used = new Set(answerTiles(puzzle));
  for (const d of raw.decoys) {
    if (!isStr(d) || !(ROOT.test(d) || (isEnding(d) && ENDING.test(d.slice(1))))) return `decoy ${String(d)} must be a root or an -ending`;
    if (used.has(d)) return `decoy ${d} is in an answer`;
  }
  if (new Set(raw.decoys).size !== raw.decoys.length) return "decoys must differ";
  return null;
}
