/**
 * Simulated players for the difficulty test (test-only, never bundled).
 *
 * Every bot sees the same candidates: runs of 4 to 8 letters that cross a gap and spell a word it
 * knows (a common English word, or a member of a theme it knows). They differ in what they notice
 * and whether they use the theme.
 */
import { readFileSync } from "node:fs";
import { MAX_LEN, MIN_LEN, type Puzzle } from "../content";
import { type Board, boardOf, check, foundSet, refusalOf, resultOf, type State, statusOf, themeShown } from "../logic";
import { crossesGap, type Span, squash } from "../text";
import { CATEGORIES } from "./categories";

export const COMMON = new Set(
  readFileSync(new URL("./common-words.txt", import.meta.url), "utf8")
    .split("\n")
    .filter(Boolean),
);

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

/** The theme of the day is the category "today"; the library's own categories sit beside it. */
export const TODAY = "today";

export interface Candidate {
  span: Span;
  text: string;
  /** Categories this word belongs to (library names, plus TODAY for the day's list). */
  cats: string[];
}

export function candidatesOf(puzzle: Puzzle, board: Board): Candidate[] {
  const cats = new Map<string, string[]>();
  const add = (w: string, c: string) => cats.set(w, [...(cats.get(w) ?? []), c]);
  for (const [name, words] of Object.entries(CATEGORIES)) for (const w of words) add(squash(w), name);
  for (const w of puzzle.categoryList) add(squash(w), TODAY);
  const { chars } = board.letters;
  const out: Candidate[] = [];
  for (let s = 0; s < chars.length; s++) {
    for (let n = MIN_LEN; n <= MAX_LEN && s + n <= chars.length; n++) {
      const span: Span = [s, s + n];
      if (!crossesGap(board.letters, span)) continue;
      const text = chars.slice(s, s + n);
      const c = cats.get(text) ?? [];
      if (c.length || COMMON.has(text)) out.push({ span, text, cats: c });
    }
  }
  return out;
}

export interface Run {
  won: boolean;
  found: number;
  score: number;
  perfect: boolean;
  checks: number;
}

type Chooser = (open: Candidate[], state: State) => Candidate | null;

/** Plays until the hunt ends. A bot with nothing left to try spends a life on a random run. */
function play(puzzle: Puzzle, choose: (board: Board, all: Candidate[], r: Rand) => Chooser, r: Rand): Run {
  const board = boardOf(puzzle);
  const all = candidatesOf(puzzle, board);
  const next = choose(board, all, r);
  let state: State = { checks: [] };
  for (let guard = 0; statusOf(state, board) === "playing" && guard < 200; guard++) {
    const open = all.filter((c) => refusalOf(c.span, state, board) === null);
    const c = next(open, state);
    const span = c?.span ?? randomSpan(board, state, r);
    if (!span) break;
    state = check(state, span);
  }
  const result = resultOf(state, board)!;
  return { won: result.outcome === "won", found: foundSet(state, board).size, score: result.score ?? 0, perfect: !!result.perfect, checks: state.checks.length };
}

function randomSpan(board: Board, state: State, r: Rand): Span | null {
  for (let i = 0; i < 500; i++) {
    const n = MIN_LEN + Math.floor(r() * (MAX_LEN - MIN_LEN + 1));
    const s = Math.floor(r() * (board.letters.chars.length - n));
    const span: Span = [s, s + n];
    if (refusalOf(span, state, board) === null) return span;
  }
  return null;
}

/** Categories every found word belongs to. */
function sharedCats(state: State, board: Board, all: Candidate[]): string[] {
  const found = [...foundSet(state, board)].map((i) => board.hidden[i]!.word);
  if (!found.length) return [];
  const catsOf = (w: string) => all.find((c) => c.text === w)?.cats ?? [];
  return catsOf(found[0]!).filter((c) => found.every((w) => catsOf(w).includes(c)));
}

/** Uniformly random legal runs. */
export const randomBot = (puzzle: Puzzle, r: Rand) => play(puzzle, (board) => (_open, state) => {
  void board;
  void state;
  return null;
}, r);

/** Swipes any word it recognizes, in any order, with no thought for the theme. */
export const naiveBot = (puzzle: Puzzle, r: Rand) => play(puzzle, () => (open) => (open.length ? pick(open, r) : null), r);

/**
 * Ignores the theme: knows every category word when it sees one and tries those before plain words,
 * but never narrows to the theme, even after it is shown.
 */
export const skipperBot = (puzzle: Puzzle, r: Rand) =>
  play(puzzle, () => (open) => {
    const themed = open.filter((c) => c.cats.length);
    return themed.length ? pick(themed, r) : open.length ? pick(open, r) : null;
  }, r);

/**
 * Notices everything and reasons about the theme: tries the category with the most words in the
 * story, narrows to what its finds share, and uses the theme once it shows.
 */
export const strongBot = (puzzle: Puzzle, r: Rand) =>
  play(puzzle, (board, all) => (open, state) => {
    const pool = themePool(open, state, board, all, () => true);
    return pool.length ? pick(pool, r) : open.length ? pick(open, r) : null;
  }, r);

/**
 * A decent, unhurried player. It spots only some of the tucked words on a read (`notice`), and doesn't
 * know every member of the theme (`knows`). It guesses at a theme from what it has spotted, narrows once
 * two finds agree, and now and then swipes a plain word that just looks tucked (`stray`). When stuck it
 * rereads the story, but only twice in a game; after that it guesses from what it has seen.
 */
export const typicalBot = (puzzle: Puzzle, r: Rand, notice = 0.4, knows = 0.85, stray = 0.2) =>
  play(puzzle, (board, all) => {
    const unknown = new Set(all.filter((c) => c.cats.includes(TODAY) && r() > knows).map((c) => c.text));
    const known = all.map((c) => (unknown.has(c.text) ? { ...c, cats: c.cats.filter((x) => x !== TODAY) } : c));
    const key = (c: Candidate) => `${c.span[0]}:${c.span[1]}`;
    const byKey = new Map(known.map((c) => [key(c), c]));
    const seen = new Set<string>();
    const read = (p: number) => known.forEach((c) => r() < p && seen.add(key(c)));
    read(notice);
    let rereads = 2;
    return (open, state) => {
      const mine = open.map((c) => byKey.get(key(c))!);
      const isSeen = (c: Candidate) => seen.has(key(c));
      if (r() < stray) {
        const plain = mine.filter((c) => !c.cats.length && isSeen(c));
        if (plain.length) return pick(plain, r);
      }
      for (;;) {
        const pool = themePool(mine, state, board, known, isSeen, foundSet(state, board).size < 2);
        if (pool.length) return pick(pool, r);
        if (rereads-- <= 0) break;
        read(themeShown(state, board) ? 0.5 : 0.35);
      }
      const rest = mine.filter(isSeen);
      return rest.length ? pick(rest, r) : null;
    };
  }, r);

/**
 * What a theme-aware player would try next: the shown theme's words; else the words of the category its
 * finds share; else the category with the most spotted words (or any category word, when `loose`).
 */
function themePool(open: Candidate[], state: State, board: Board, all: Candidate[], seen: (c: Candidate) => boolean, loose = false): Candidate[] {
  const spotted = open.filter(seen);
  if (themeShown(state, board)) return spotted.filter((c) => c.cats.includes(TODAY));
  const shared = sharedCats(state, board, all);
  const counts = new Map<string, number>();
  for (const c of spotted) for (const cat of c.cats) if (!shared.length || shared.includes(cat)) counts.set(cat, (counts.get(cat) ?? 0) + 1);
  if (!counts.size) return [];
  if (loose && !shared.length) return spotted.filter((c) => c.cats.length);
  const best = Math.max(...counts.values());
  const top = [...counts].filter(([, n]) => n === best).map(([cat]) => cat);
  return spotted.filter((c) => c.cats.some((cat) => top.includes(cat)));
}

export interface Summary {
  /** Any find: Cleared or better. */
  winRate: number;
  /** Four or more finds: Good or better. */
  goodRate: number;
  purrfectRate: number;
  medianFound: number;
  tiers: Record<string, number>;
}

export function summarize(runs: Run[]): Summary {
  const tier = (x: Run) => (!x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared");
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  const found = runs.map((x) => x.found).sort((a, b) => a - b);
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    goodRate: runs.filter((x) => x.won && x.score >= 60).length / runs.length,
    purrfectRate: runs.filter((x) => x.perfect).length / runs.length,
    medianFound: found[Math.floor(found.length / 2)]!,
    tiers,
  };
}
