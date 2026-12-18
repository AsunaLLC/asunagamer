/**
 * Pure rules for Mewphabet. No DOM here, so it is easy to test.
 *
 * A puzzle is Mewtex's secret alphabet (a handful of letters in a new order), a
 * dictionary page of real words sorted in that order, and five new words. The
 * player works out which letters come before which (the first letter where two
 * neighbouring words differ) and files each new word into its gap in the list.
 * Filing is free; the one submission is graded.
 */
import { aboveChance, grade } from "@purrhaps/play/grade";
import { countLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

/** Every puzzle files five new words. */
export const NEW_WORDS = 5;
/**
 * The chance line: filing every word in a random gap gets at most one right 93% of the time (a page of 10 to
 * 12 words has 11 to 13 gaps). That many is Knocked off; the score rescales the words above it.
 */
export const CHANCE_AT = 1;
/** Words filed right to clear it: two of five. */
export const PASS_AT = CHANCE_AT + 1;
export const MIN_LETTERS = 7;
export const MAX_LETTERS = 9;
export const MIN_DICTIONARY = 8;
export const MAX_DICTIONARY = 12;
export const MIN_WORD = 2;
export const MAX_WORD = 8;

export interface Puzzle {
  /** The secret alphabet, first letter first. Lowercase, distinct. Never shown until the review. */
  letters: string;
  /** The dictionary page: real words using only those letters, sorted in the secret order. */
  dictionary: string[];
  /** The five words to file. Each belongs in its own gap, and the page decides where. */
  newWords: string[];
}

/** Where a new word sits: gap g is just above dictionary word g (gap n is after the last word), or null in the tray. */
export type Slot = number | null;

export interface State {
  /** slots[i] is the gap new word i is filed in, or null. Moving words is free. */
  slots: Slot[];
  /** Letter pairs the player has found by comparing two rows, as "ab" (a before b). Free notes. */
  clues: string[];
  /** The filing that was submitted, once. */
  submitted: number[] | null;
}

export type Status = "playing" | "won" | "lost";

// ---------------------------------------------------------------------------
// Letter order

/** Index of the first letter where `a` and `b` differ, or -1 if one starts the other (or they are equal). */
export function firstDiff(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return i;
  return -1;
}

/** Compare two words in the alphabet `letters`: negative when `a` comes first. Shorter first when one starts the other. */
export function compareIn(letters: string, a: string, b: string): number {
  const i = firstDiff(a, b);
  if (i === -1) return a.length - b.length;
  return letters.indexOf(a[i]!) - letters.indexOf(b[i]!);
}

/** The letter pair two rows teach: [earlier word's letter, later word's letter], or null if one starts the other. */
export function pairOf(earlier: string, later: string): [string, string] | null {
  const i = firstDiff(earlier, later);
  return i === -1 ? null : [earlier[i]!, later[i]!];
}

/** Letter pairs read straight off neighbouring rows of the page ("ab": a before b), without repeats. */
export function directPairs(dictionary: readonly string[]): string[] {
  const out = new Set<string>();
  for (let i = 1; i < dictionary.length; i++) {
    const p = pairOf(dictionary[i - 1]!, dictionary[i]!);
    if (p) out.add(p[0] + p[1]);
  }
  return [...out];
}

/** Shortest chain lengths between every two letters the pairs mention, cached per pairs array. */
const chainCache = new WeakMap<readonly string[], Map<string, number>>();
function chains(pairs: readonly string[]): Map<string, number> {
  const cached = chainCache.get(pairs);
  if (cached) return cached;
  const next = new Map<string, string[]>();
  for (const p of pairs) next.set(p[0]!, [...(next.get(p[0]!) ?? []), p[1]!]);
  const out = new Map<string, number>();
  for (const a of next.keys()) {
    let frontier = [a];
    const seen = new Set([a]);
    for (let depth = 1; frontier.length; depth++) {
      const step: string[] = [];
      for (const x of frontier)
        for (const y of next.get(x) ?? [])
          if (!seen.has(y)) {
            seen.add(y);
            out.set(a + y, depth);
            step.push(y);
          }
      frontier = step;
    }
  }
  chainCache.set(pairs, out);
  return out;
}

/** Shortest chain length from letter a to letter b using the pairs (1 = a pair itself), or Infinity. */
export function chainLength(pairs: readonly string[], a: string, b: string): number {
  if (a === b) return 0;
  return chains(pairs).get(a + b) ?? Infinity;
}

/**
 * How far the page decides word `w` against dictionary word `d`: "before"/"after" with the chain length the
 * letter comparison needs, or "unknown" when the page doesn't settle it. One word starting the other is decided
 * by length (chain 0).
 */
export function relation(pairs: readonly string[], w: string, d: string): { rel: "before" | "after" | "unknown"; chain: number } {
  const i = firstDiff(w, d);
  if (i === -1) return { rel: w.length < d.length ? "before" : "after", chain: 0 };
  const a = w[i]!;
  const b = d[i]!;
  const fwd = chainLength(pairs, a, b);
  if (fwd < Infinity) return { rel: "before", chain: fwd };
  const back = chainLength(pairs, b, a);
  if (back < Infinity) return { rel: "after", chain: back };
  return { rel: "unknown", chain: Infinity };
}

/** The gap a word belongs in: how many dictionary words come before it in the secret order. */
export function trueGap(letters: string, dictionary: readonly string[], w: string): number {
  return dictionary.filter((d) => compareIn(letters, d, w) < 0).length;
}

/** The gaps every new word belongs in. */
export function answerOf(puzzle: Puzzle): number[] {
  return puzzle.newWords.map((w) => trueGap(puzzle.letters, puzzle.dictionary, w));
}

/** The two comparisons that pin a word to its gap (with the rows either side), with the chains they need. */
export function boundaryChains(puzzle: Puzzle, w: string): number[] {
  const pairs = directPairs(puzzle.dictionary);
  const g = trueGap(puzzle.letters, puzzle.dictionary, w);
  const out: number[] = [];
  const above = puzzle.dictionary[g - 1];
  const below = puzzle.dictionary[g];
  if (above !== undefined) out.push(relation(pairs, w, above).chain);
  if (below !== undefined) out.push(relation(pairs, w, below).chain);
  return out;
}

// ---------------------------------------------------------------------------
// Validation

const WORD = /^[a-z]+$/;

/** Why `p` is not a fair puzzle, or null if it is. */
export function puzzleProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "not an object";
  const { letters, dictionary, newWords } = p as Record<string, unknown>;
  if (typeof letters !== "string" || !WORD.test(letters)) return "letters must be lowercase a-z";
  if (letters.length < MIN_LETTERS || letters.length > MAX_LETTERS) return `letters must be ${MIN_LETTERS} to ${MAX_LETTERS} long`;
  if (new Set(letters).size !== letters.length) return "letters repeat";
  const isWord = (w: unknown): w is string =>
    typeof w === "string" && WORD.test(w) && w.length >= MIN_WORD && w.length <= MAX_WORD && [...w].every((c) => letters.includes(c));
  if (!Array.isArray(dictionary) || dictionary.length < MIN_DICTIONARY || dictionary.length > MAX_DICTIONARY)
    return `the dictionary needs ${MIN_DICTIONARY} to ${MAX_DICTIONARY} words`;
  if (!dictionary.every(isWord)) return "a dictionary word is malformed or uses a letter outside the alphabet";
  if (!Array.isArray(newWords) || newWords.length !== NEW_WORDS) return `there must be ${NEW_WORDS} new words`;
  if (!newWords.every(isWord)) return "a new word is malformed or uses a letter outside the alphabet";
  const all = [...dictionary, ...newWords] as string[];
  if (new Set(all).size !== all.length) return "a word repeats";
  for (const a of all) for (const b of all) if (a !== b && b.startsWith(a)) return `${a} starts ${b}: no word may start another`;
  for (let i = 1; i < dictionary.length; i++)
    if (compareIn(letters, dictionary[i - 1]!, dictionary[i]!) >= 0) return `the dictionary is out of order at ${dictionary[i]}`;
  const puzzle = { letters, dictionary, newWords } as Puzzle;
  const pairs = directPairs(puzzle.dictionary);
  for (const w of puzzle.newWords)
    for (const d of puzzle.dictionary)
      if (relation(pairs, w, d).rel === "unknown") return `the page doesn't decide ${w} against ${d}`;
  const gaps = answerOf(puzzle);
  if (new Set(gaps).size !== NEW_WORDS) return "two new words belong in the same gap";
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

// ---------------------------------------------------------------------------
// State and moves

export const emptyState = (): State => ({ slots: Array<Slot>(NEW_WORDS).fill(null), clues: [], submitted: null });

const gapCount = (puzzle: Puzzle) => puzzle.dictionary.length + 1;
const isGap = (puzzle: Puzzle, g: unknown): g is number => Number.isInteger(g) && (g as number) >= 0 && (g as number) < gapCount(puzzle);

export function statusOf(state: State, puzzle: Puzzle): Status {
  if (!state.submitted) return "playing";
  return grade({ score: scoreFor(rightCount(state.submitted, answerOf(puzzle))) }).outcome;
}

/** File new word `word` in gap `gap` (or back in the tray with null). Free, never mutates. */
export function fileWord(state: State, puzzle: Puzzle, word: number, gap: Slot): State {
  if (state.submitted || !Number.isInteger(word) || word < 0 || word >= NEW_WORDS) return state;
  if (gap !== null && !isGap(puzzle, gap)) return state;
  if (state.slots[word] === gap) return state;
  const slots = [...state.slots];
  slots[word] = gap;
  return { ...state, slots };
}

/** Is "ab" (a before b) true in this puzzle's alphabet? */
export function isTrueClue(puzzle: Puzzle, clue: string): boolean {
  if (clue.length !== 2 || clue[0] === clue[1]) return false;
  const a = puzzle.letters.indexOf(clue[0]!);
  const b = puzzle.letters.indexOf(clue[1]!);
  return a !== -1 && b !== -1 && a < b;
}

/**
 * Compare two dictionary rows (by index). Returns the letter index that differs in each and the clue it
 * teaches, and the state with that clue noted. Free.
 */
export function compareRows(
  state: State,
  puzzle: Puzzle,
  i: number,
  j: number,
): { state: State; at: number; clue: string | null } {
  const lo = Math.min(i, j);
  const hi = Math.max(i, j);
  const a = puzzle.dictionary[lo];
  const b = puzzle.dictionary[hi];
  if (a === undefined || b === undefined || lo === hi) return { state, at: -1, clue: null };
  const p = pairOf(a, b);
  if (!p) return { state, at: -1, clue: null };
  const clue = p[0] + p[1];
  const at = firstDiff(a, b);
  if (state.clues.includes(clue)) return { state, at, clue };
  return { state: { ...state, clues: [...state.clues, clue] }, at, clue };
}

/** Why the filing can't be submitted right now, or null. */
export function submitBlocker(state: State): "over" | "incomplete" | null {
  if (state.submitted) return "over";
  if (state.slots.some((s) => s === null)) return "incomplete";
  return null;
}

/** The one graded submission. */
export function submit(state: State): State {
  if (submitBlocker(state) !== null) return state;
  return { ...state, submitted: state.slots.map((s) => s as number) };
}

export function rightCount(filed: readonly number[], answer: readonly number[]): number {
  return filed.filter((g, i) => g === answer[i]).length;
}

/** Each new word right (true) or wrong, once submitted. */
export function marks(state: State, puzzle: Puzzle): boolean[] | null {
  if (!state.submitted) return null;
  const answer = answerOf(puzzle);
  return state.submitted.map((g, i) => g === answer[i]);
}

// ---------------------------------------------------------------------------
// Scoring

/** Points model above the chance line: 0 or 1 right is 0, then 2 is 25 (Cleared), 3 is 50, 4 is 75 (Good), 5 is 100. */
export function scoreFor(right: number): number {
  return aboveChance(Math.max(0, Math.min(NEW_WORDS, right)), CHANCE_AT, NEW_WORDS);
}

/** Spoiler-free: one mark per new word in the tray's order, then a paw for a clean sweep or a sad cat. */
export function shareBody(state: State, puzzle: Puzzle): string {
  const m = marks(state, puzzle) ?? [];
  const order = trayOrder(puzzle);
  const row = order.map((i) => (m[i] ? SHARE_EMOJI.hit : SHARE_EMOJI.miss)).join("");
  const right = m.filter(Boolean).length;
  const tail = right === NEW_WORDS ? ` ${PAW}` : right < PASS_AT ? " 😿" : "";
  return `${row}${tail}\nFiled in Mewtex's alphabet`;
}

export function resultOf(state: State, puzzle: Puzzle): CompleteResult | null {
  if (!state.submitted) return null;
  const right = rightCount(state.submitted, answerOf(puzzle));
  return {
    ...grade({ score: scoreFor(right), perfect: right === NEW_WORDS }),
    tries: 1,
    shareBody: shareBody(state, puzzle),
    scoreLabel: countLabel(right, NEW_WORDS, "filed"),
  };
}

/** New words in the order the tray shows them: normal A to Z, so the order gives nothing away. */
export function trayOrder(puzzle: Puzzle): number[] {
  return puzzle.newWords
    .map((w, i) => ({ w, i }))
    .sort((x, y) => (x.w < y.w ? -1 : x.w > y.w ? 1 : 0))
    .map((x) => x.i);
}

/** Sanitize saved state: valid gaps only, clues that are true, and a submission only if it is complete. */
export function restoreState(saved: unknown, puzzle: Puzzle): State {
  const raw = (typeof saved === "object" && saved !== null ? saved : {}) as Record<string, unknown>;
  const state = emptyState();
  if (Array.isArray(raw.slots) && raw.slots.length === NEW_WORDS)
    state.slots = raw.slots.map((s) => (isGap(puzzle, s) ? s : null));
  if (Array.isArray(raw.clues))
    state.clues = [...new Set(raw.clues.filter((c): c is string => typeof c === "string" && isTrueClue(puzzle, c)))].slice(0, 40);
  if (Array.isArray(raw.submitted) && raw.submitted.length === NEW_WORDS && raw.submitted.every((g) => isGap(puzzle, g))) {
    const filed = [...(raw.submitted as number[])];
    return { slots: [...filed], clues: state.clues, submitted: filed };
  }
  return state;
}
