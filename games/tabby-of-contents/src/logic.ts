/** Pure rules for Tabby of Contents. No DOM here, so it is easy to test. */
import { grade } from "@purrhaps/play/grade";
import { countLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

/** Every puzzle has six articles: six contents cards and six titles. */
export const ARTICLE_COUNT = 6;
/**
 * The chance line: shuffling the titles onto the cards gets 2 or fewer right 92% of the time. That many
 * is Knocked off; 3 right clears it. (Six titles can't be exactly five right.)
 */
export const CHANCE_AT = 2;
/** Cards right to clear it. */
export const PASS_AT = CHANCE_AT + 1;
/** Contents show headings and their subheadings (2.1), like Wikipedia's own box, but no deeper. */
export const MAX_DEPTH = 2;
/** Reference and navigation sections say nothing about the article, so puzzles leave them out. */
export const LEAVE_OUT: ReadonlySet<string> = new Set([
  "see also",
  "references",
  "notes",
  "external links",
  "further reading",
  "bibliography",
  "sources",
  "citations",
  "footnotes",
  "works cited",
  "notes and references",
  "references and notes",
  "explanatory notes",
  "general sources",
  "cited sources",
  "general and cited sources",
]);
/** The licence of Wikipedia's text, including its headings. */
export const LICENSE = "CC BY-SA 4.0";

const MAX_TITLE = 60;
const MAX_TEXT = 100;
const MAX_SECTIONS = 16;

export interface Section {
  /** Wikipedia-style number: "2" for a heading, "2.1" for a subheading. */
  number: string;
  text: string;
}

export interface Article {
  title: string;
  /** Wikipedia's short description, shown once the article is revealed. */
  description?: string;
  sections: Section[];
  /** The revision the headings were read from, and its date (YYYY-MM-DD). */
  revision: number;
  date: string;
}

export interface Puzzle {
  /** In contents-card order (A, B, ...). Titles are shown alphabetically. */
  articles: Article[];
}

const isText = (s: unknown, max: number): s is string =>
  typeof s === "string" && s.trim() === s && s.length > 0 && s.length <= max && !/[\r\n]/.test(s);

function isSection(s: unknown): s is Section {
  if (typeof s !== "object" || s === null) return false;
  const { number, text } = s as Record<string, unknown>;
  return typeof number === "string" && /^[1-9][0-9]?(\.[1-9][0-9]?)?$/.test(number) && isText(text, MAX_TEXT);
}

function isArticle(a: unknown): a is Article {
  if (typeof a !== "object" || a === null) return false;
  const { title, description, sections, revision, date } = a as Record<string, unknown>;
  return (
    isText(title, MAX_TITLE) &&
    (description === undefined || isText(description, MAX_TEXT)) &&
    Array.isArray(sections) &&
    sections.length >= 2 &&
    sections.length <= MAX_SECTIONS &&
    sections.every(isSection) &&
    Number.isSafeInteger(revision) &&
    (revision as number) > 0 &&
    typeof date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(date)
  );
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const { articles } = p as Record<string, unknown>;
  return (
    Array.isArray(articles) &&
    articles.length === ARTICLE_COUNT &&
    articles.every(isArticle) &&
    new Set(articles.map((a) => a.title.toLowerCase())).size === ARTICLE_COUNT
  );
}

/** Card letters: A, B, C, ... */
export function letter(list: number): string {
  return String.fromCharCode(65 + list);
}

/** Article indices in the order their titles are shown: alphabetical, so the order gives nothing away. */
export function titleOrder(puzzle: Puzzle): number[] {
  return puzzle.articles
    .map((a, i) => ({ i, key: a.title.toLowerCase() }))
    .sort((x, y) => x.key.localeCompare(y.key, "en"))
    .map((x) => x.i);
}

/** `shelf[card]` is the article whose title sits on that contents card, or null. Card i belongs to article i. */
export type Shelf = (number | null)[];

export interface State {
  /** Where the titles sit right now. Moving them is free. */
  shelf: Shelf;
  /** Every pounce so far: a full shelf, checked for how many cards are right. */
  pounces: number[][];
}

export type Status = "playing" | "won" | "lost";

export const emptyShelf = (): Shelf => Array<number | null>(ARTICLE_COUNT).fill(null);
const isIndex = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < ARTICLE_COUNT;

function isShelf(s: unknown): s is Shelf {
  if (!Array.isArray(s) || s.length !== ARTICLE_COUNT || !s.every((x) => x === null || isIndex(x))) return false;
  const placed = s.filter((x) => x !== null);
  return new Set(placed).size === placed.length;
}

/** Every card has a title. */
export function isFull(shelf: Shelf): shelf is number[] {
  return shelf.every((x) => x !== null);
}

/** How many cards carry their own article's title. This count is all a pounce reveals. */
export function hits(shelf: Shelf): number {
  return shelf.filter((a, card) => a === card).length;
}

/** Most cards right in any check. */
export const bestHits = (state: State): number => Math.max(0, ...state.pounces.map(hits));

/** Every card right ends the game; otherwise the last check decides, by the score of the best one. */
export function statusOf(state: State, maxTries: number): Status {
  if (state.pounces.some((p) => hits(p) === ARTICLE_COUNT)) return "won";
  if (state.pounces.length < maxTries) return "playing";
  return grade({ score: scoreFor(bestHits(state), state.pounces.length) }).outcome;
}

/** Titles not on any card, in display order. */
export function tray(state: State, puzzle: Puzzle): number[] {
  return titleOrder(puzzle).filter((a) => !state.shelf.includes(a));
}

/**
 * Put `article`'s title on `card`. A title already on that card swaps to where the moved one came from
 * (another card, or back to the tray). Free, and never mutates.
 */
export function place(state: State, maxTries: number, article: number, card: number): State {
  if (!isIndex(article) || !isIndex(card) || statusOf(state, maxTries) !== "playing") return state;
  const from = state.shelf.indexOf(article);
  if (from === card) return state;
  const shelf = [...state.shelf];
  const displaced = shelf[card] ?? null;
  shelf[card] = article;
  if (from !== -1) shelf[from] = displaced;
  return { shelf, pounces: state.pounces };
}

/** Take `article`'s title off its card, back to the tray. */
export function unplace(state: State, maxTries: number, article: number): State {
  const at = state.shelf.indexOf(article);
  if (at === -1 || statusOf(state, maxTries) !== "playing") return state;
  const shelf = [...state.shelf];
  shelf[at] = null;
  return { shelf, pounces: state.pounces };
}

const sameShelf = (a: Shelf, b: Shelf) => a.every((x, i) => x === b[i]);

/** Why the shelf can't be pounced on right now, or null if it can. */
export function pounceBlocker(state: State, maxTries: number): "over" | "incomplete" | "repeat" | null {
  if (statusOf(state, maxTries) !== "playing") return "over";
  if (!isFull(state.shelf)) return "incomplete";
  if (state.pounces.some((p) => sameShelf(p, state.shelf))) return "repeat";
  return null;
}

/** Spend a paw to check the shelf. The titles stay where they are, so the player can rearrange. */
export function pounce(state: State, maxTries: number): State {
  if (pounceBlocker(state, maxTries) !== null) return state;
  return { shelf: [...state.shelf], pounces: [...state.pounces, [...(state.shelf as number[])]] };
}

/** The pounce (0-based) from which this card carried its own title through to the last pounce, or null if it ended wrong. */
export function rightSince(state: State, card: number): number | null {
  let since: number | null = null;
  state.pounces.forEach((p, i) => {
    if (p[card] !== card) since = null;
    else if (since === null) since = i;
  });
  return since;
}

export interface Score {
  /** 0..100: all six is 100, one swapped pair 70, three right 30; at the chance line or under, 0. */
  score: number;
  /** All six right on the first check. */
  perfect: boolean;
  /** Single line and spoiler-free, e.g. "4/6 cards". */
  scoreLabel: string;
}

/** Points for the cards right in the best check: 6 is Purrfect, 4 (one pair swapped) Good, 3 Cleared. */
const SCORE_BY_RIGHT = [0, 0, 0, 30, 70, 85, 100];

/** Partial-credit model: graded by the cards right in the best check; extra checks (if a day allows them) cost 15, never below 1. */
export function scoreFor(right: number, checks = 1): number {
  const base = right <= CHANCE_AT ? 0 : (SCORE_BY_RIGHT[Math.min(right, ARTICLE_COUNT)] ?? 0);
  return base === 0 ? 0 : Math.max(1, base - 15 * Math.max(0, checks - 1));
}

export function scoreOf(state: State, maxTries: number): Score {
  const best = bestHits(state);
  const used = state.pounces.length;
  return {
    score: scoreFor(best, Math.max(1, used)),
    perfect: best === ARTICLE_COUNT && used === 1,
    scoreLabel: countLabel(best, ARTICLE_COUNT, "cards"),
  };
}

/**
 * Cat-themed and spoiler-free: one row per pounce showing only how many cards were right
 * (purple squares first, so the row says nothing about which), then the paws left, or a sad cat.
 */
export function shareBody(state: State, maxTries: number): string {
  const rows = state.pounces.map((p) => SHARE_EMOJI.hit.repeat(hits(p)) + SHARE_EMOJI.miss.repeat(ARTICLE_COUNT - hits(p)));
  const won = statusOf(state, maxTries) === "won";
  const tail = won ? (bestHits(state) === ARTICLE_COUNT ? ` ${PAW}` : "") : " 😿";
  return rows.join("\n") + tail;
}

/** Everything the host needs once the game is over. */
export function resultOf(state: State, maxTries: number): CompleteResult {
  const { score, perfect, scoreLabel } = scoreOf(state, maxTries);
  return {
    ...grade({ score, perfect }),
    tries: Math.max(1, state.pounces.length),
    shareBody: shareBody(state, maxTries),
    scoreLabel,
  };
}

/** Sanitize state restored from the host: keep valid, distinct pounces up to the end of the game, and a valid shelf. */
export function restoreState(saved: unknown, maxTries: number): State {
  const raw = (typeof saved === "object" && saved !== null ? saved : {}) as Partial<Record<keyof State, unknown>>;
  let state: State = { shelf: emptyShelf(), pounces: [] };
  if (Array.isArray(raw.pounces)) {
    for (const p of raw.pounces as unknown[]) {
      if (!isShelf(p) || !isFull(p)) continue;
      const next = pounce({ shelf: [...p], pounces: state.pounces }, maxTries);
      if (next.pounces.length > state.pounces.length) state = next;
    }
  }
  const last = state.pounces[state.pounces.length - 1];
  const shelf = isShelf(raw.shelf) && statusOf(state, maxTries) === "playing" ? [...raw.shelf] : last ? [...last] : emptyShelf();
  return { shelf, pounces: state.pounces };
}
