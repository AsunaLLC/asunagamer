/** Pure rules for Cat Scan. No DOM here, so it is easy to test. */
import { SHARE_EMOJI } from "@purrhaps/theme";

/** The board is always 4×4. */
export const BOARD_SIZE = 16;
const FULL = (1 << BOARD_SIZE) - 1;
const MIN_QUESTIONS = 4;
const MAX_QUESTIONS = 14;
const MAX_GROUPS = 8;
const MAX_TEXT = 40;

export type Fact = number | boolean | string;

export interface Card {
  /** Wikidata item id, e.g. "Q189505". */
  id: string;
  /** Display title, kept short for the board. */
  name: string;
  /** Wikidata-sourced facts the questions test. */
  facts: Record<string, Fact>;
}

export type Test =
  | { op: "lt" | "gt"; fact: string; value: number }
  | { op: "is" | "isnt"; fact: string }
  | { op: "eq"; fact: string; value: string };

/**
 * A yes/no scan the player can run, e.g. "Released before 1990?". Questions
 * share a `group` (the kind of fact, e.g. "Year"); once one question in a
 * group has been asked, the rest of that group is locked.
 */
export interface Question {
  id: string;
  group: string;
  /** Short chip text, e.g. "Before 1990". */
  label: string;
  text: string;
  test: Test;
}

export interface Puzzle {
  /** What the cards are, e.g. "films". */
  topic: string;
  cards: Card[];
  questions: Question[];
  /** Id of the hidden card. */
  target: string;
}

export interface State {
  /** Question ids, in the order they were run. */
  asked: string[];
}

export type Status = "playing" | "won" | "lost";
/** hit = an optimal scan, near = a weaker scan that happened to cost nothing, miss = a scan that cost ground. */
export type Grade = "hit" | "near" | "miss";

const isText = (s: unknown, max = MAX_TEXT): s is string => typeof s === "string" && s.trim().length > 0 && s.length <= max;
const isFact = (f: unknown): f is Fact =>
  typeof f === "boolean" || (typeof f === "string" && f.length <= 200) || (typeof f === "number" && Number.isFinite(f));

function isCard(c: unknown): c is Card {
  if (typeof c !== "object" || c === null) return false;
  const { id, name, facts } = c as Card;
  if (!isText(id, 20) || !isText(name, 32) || typeof facts !== "object" || facts === null || Array.isArray(facts)) return false;
  return Object.values(facts).every(isFact);
}

function isTest(t: unknown): t is Test {
  if (typeof t !== "object" || t === null) return false;
  const x = t as Record<string, unknown>;
  if (!isText(x.fact)) return false;
  if (x.op === "lt" || x.op === "gt") return typeof x.value === "number" && Number.isFinite(x.value);
  if (x.op === "is" || x.op === "isnt") return true;
  if (x.op === "eq") return typeof x.value === "string";
  return false;
}

function isQuestion(q: unknown): q is Question {
  if (typeof q !== "object" || q === null) return false;
  const { id, group, label, text, test } = q as Question;
  return isText(id) && isText(group, 20) && isText(label, 20) && isText(text) && isTest(test);
}

/** The fact a test reads has the type it expects. */
function factFits(card: Card, test: Test): boolean {
  const f = card.facts[test.fact];
  if (test.op === "lt" || test.op === "gt") return typeof f === "number";
  if (test.op === "is" || test.op === "isnt") return typeof f === "boolean";
  return typeof f === "string";
}

export function answer(card: Card, test: Test): boolean {
  const f = card.facts[test.fact];
  switch (test.op) {
    case "lt":
      return typeof f === "number" && f < test.value;
    case "gt":
      return typeof f === "number" && f > test.value;
    case "is":
      return f === true;
    case "isnt":
      return f === false;
    case "eq":
      return f === test.value;
  }
}

export const bit = (i: number) => 1 << i;
export function popcount(mask: number): number {
  let n = 0;
  for (let m = mask; m; m &= m - 1) n++;
  return n;
}
/** Card indexes in a mask, in board order. */
export function indexes(mask: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < BOARD_SIZE; i++) if (mask & bit(i)) out.push(i);
  return out;
}

/**
 * Everything derived from a puzzle: which cards answer yes to each question,
 * and the minimax solver. `depth(mask, locked)` is the fewest scans that are
 * guaranteed to corner any card in `mask` using only unlocked groups,
 * whichever card is hidden.
 */
export class Board {
  readonly puzzle: Puzzle;
  readonly target: number;
  /** Bitmask of cards answering yes, per question (puzzle order). */
  readonly yes: number[];
  /** Group names in first-seen order. */
  readonly groups: string[];
  /** Bit of each question's group. */
  readonly groupBit: number[];
  private readonly memo = new Map<number, number>();
  private readonly routes = new Map<number, number[]>();

  constructor(puzzle: Puzzle) {
    this.puzzle = puzzle;
    this.target = puzzle.cards.findIndex((c) => c.id === puzzle.target);
    this.yes = puzzle.questions.map((q) => puzzle.cards.reduce((m, c, i) => (answer(c, q.test) ? m | bit(i) : m), 0));
    this.groups = [...new Set(puzzle.questions.map((q) => q.group))];
    this.groupBit = puzzle.questions.map((q) => bit(this.groups.indexOf(q.group)));
  }

  questionIndex(id: string): number {
    return this.puzzle.questions.findIndex((q) => q.id === id);
  }

  /** The hidden card's answer to question `q`. */
  targetSays(q: number): boolean {
    return ((this.yes[q] ?? 0) & bit(this.target)) !== 0;
  }

  /** The cards left after question `q`, assuming the hidden card is among `mask`. */
  after(mask: number, q: number): number {
    const yes = this.yes[q] ?? 0;
    return this.targetSays(q) ? mask & yes : mask & ~yes;
  }

  /** A question would split `mask` into two non-empty groups. */
  useful(mask: number, q: number): boolean {
    const yes = this.yes[q] ?? 0;
    return (mask & yes) !== 0 && (mask & ~yes) !== 0;
  }

  /** A question can be run now: its group is unlocked and it would split the board. */
  allowed(mask: number, locked: number, q: number): boolean {
    return (locked & (this.groupBit[q] ?? 0)) === 0 && this.useful(mask, q);
  }

  /** Questions that can be run now, in puzzle order. */
  options(mask: number, locked: number): number[] {
    return this.yes.flatMap((_, q) => (this.allowed(mask, locked, q) ? [q] : []));
  }

  /** Fewest scans that always corner the hidden card within `mask`; Infinity if it can't be guaranteed. */
  depth(mask: number, locked = 0): number {
    if (popcount(mask) <= 1) return 0;
    const key = mask + locked * 0x10000;
    const cached = this.memo.get(key);
    if (cached !== undefined) return cached;
    let best = Infinity;
    for (const q of this.options(mask, locked)) {
      const worst = this.worstAfter(mask, locked, q);
      if (worst < best) best = worst;
    }
    this.memo.set(key, best);
    return best;
  }

  /** Worst case if you ask `q` now and play perfectly afterwards. */
  worstAfter(mask: number, locked: number, q: number): number {
    const yes = this.yes[q] ?? 0;
    const next = locked | (this.groupBit[q] ?? 0);
    return 1 + Math.max(this.depth(mask & yes, next), this.depth(mask & ~yes, next));
  }

  /** Par: the fewest scans that always corner the hidden card from the full board. */
  get par(): number {
    return this.depth(FULL, 0);
  }

  /**
   * Mewtex's route for today's hidden card: optimal (minimax) at every step,
   * and among those the shortest for this card. Returns question indexes.
   */
  route(mask = FULL, locked = 0): number[] {
    if (popcount(mask) <= 1) return [];
    const key = mask + locked * 0x10000;
    const cached = this.routes.get(key);
    if (cached) return cached;
    const d = this.depth(mask, locked);
    let best: number[] | null = null;
    for (const q of this.options(mask, locked)) {
      if (this.worstAfter(mask, locked, q) !== d) continue;
      const rest = this.route(this.after(mask, q), locked | (this.groupBit[q] ?? 0));
      if (!best || rest.length + 1 < best.length) best = [q, ...rest];
    }
    const out = best ?? [];
    this.routes.set(key, out);
    return out;
  }

  /** Fewest questions (one per group) whose answers alone single out the hidden card, in hindsight. */
  shortestIsolation(): number {
    const goal = bit(this.target);
    const n = this.yes.length;
    for (let k = 0; k <= this.groups.length; k++) {
      const search = (from: number, left: number, mask: number, locked: number): boolean => {
        if (left === 0) return mask === goal;
        for (let q = from; q < n; q++) {
          if (locked & (this.groupBit[q] ?? 0)) continue;
          if (search(q + 1, left - 1, this.after(mask, q), locked | (this.groupBit[q] ?? 0))) return true;
        }
        return false;
      };
      if (search(0, k, FULL, 0)) return k;
    }
    return Infinity;
  }
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const { topic, cards, questions, target } = p as Puzzle;
  if (!isText(topic) || !Array.isArray(cards) || !Array.isArray(questions) || typeof target !== "string") return false;
  if (cards.length !== BOARD_SIZE || !cards.every(isCard)) return false;
  if (new Set(cards.map((c) => c.id)).size !== cards.length) return false;
  if (!cards.some((c) => c.id === target)) return false;
  if (questions.length < MIN_QUESTIONS || questions.length > MAX_QUESTIONS || !questions.every(isQuestion)) return false;
  if (new Set(questions.map((q) => q.id)).size !== questions.length) return false;
  if (!questions.every((q) => cards.every((c) => factFits(c, q.test)))) return false;
  const board = new Board(p as Puzzle);
  if (board.groups.length > MAX_GROUPS) return false;
  // Every question splits the full board, and a careful player can always corner the hidden card.
  return board.yes.every((_, q) => board.useful(FULL, q)) && Number.isFinite(board.par);
}

export interface Step {
  question: number;
  /** The hidden card's answer. */
  said: boolean;
  /** Cards still standing before and after this scan. */
  before: number;
  after: number;
  grade: Grade;
}

/** Replay the scans in `state` against the board. */
export function steps(board: Board, asked: string[]): Step[] {
  let mask = FULL;
  let locked = 0;
  return asked.map((id) => {
    const q = board.questionIndex(id);
    const before = mask;
    const after = board.after(mask, q);
    const next = locked | (board.groupBit[q] ?? 0);
    const d = board.depth(before, locked);
    const left = board.depth(after, next);
    const grade: Grade =
      Number.isFinite(d) && board.worstAfter(before, locked, q) === d ? "hit" : left < d || (left < Infinity && d === Infinity) ? "near" : "miss";
    mask = after;
    locked = next;
    return { question: q, said: board.targetSays(q), before, after, grade };
  });
}

/** Cards still standing after the scans in `state`, and the groups they used up. */
export function position(board: Board, state: State): { mask: number; locked: number } {
  let mask = FULL;
  let locked = 0;
  for (const id of state.asked) {
    const q = board.questionIndex(id);
    mask = board.after(mask, q);
    locked |= board.groupBit[q] ?? 0;
  }
  return { mask, locked };
}

/** Won with one card left; lost when out of lives or when no unlocked scan can split what's left. */
export function statusOf(board: Board, state: State, maxTries: number): Status {
  const { mask, locked } = position(board, state);
  if (popcount(mask) === 1) return "won";
  if (state.asked.length >= maxTries || board.options(mask, locked).length === 0) return "lost";
  return "playing";
}

/**
 * Normalized 0..100 score. Par or better is 100; each extra scan steps down
 * from 85 to 40 at the last life; a miss is 0.
 */
export function scoreFor(scans: number, par: number, maxTries: number, outcome: "won" | "lost"): number {
  if (outcome === "lost") return 0;
  if (scans <= par) return 100;
  const span = Math.max(1, maxTries - par - 1);
  return Math.round(85 - (45 * Math.min(span, scans - par - 1)) / span);
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface Result {
  outcome: "won" | "lost";
  tries: number;
  score: number;
  perfect: boolean;
  scoreLabel: string;
  shareBody: string;
}

export function resultOf(board: Board, state: State, maxTries: number): Result {
  const outcome = statusOf(board, state, maxTries) === "won" ? "won" : "lost";
  const tries = state.asked.length;
  const par = board.par;
  const score = scoreFor(tries, par, maxTries, outcome);
  const perfect = outcome === "won" && tries <= par;
  const scoreLabel =
    outcome === "lost"
      ? `It slipped away · par ${par}`
      : perfect
        ? `Cornered in ${plural(tries, "scan")} · Purrfect!`
        : `Cornered in ${plural(tries, "scan")} · par ${par}`;
  return { outcome, tries, score, perfect, scoreLabel, shareBody: shareBody(board, state, outcome) };
}

/**
 * Spoiler-free: one square per scan (sharp, lucky or costly), then how the
 * board shrank and whether the mouse was cornered or got away. No titles or questions.
 */
export function shareBody(board: Board, state: State, outcome: "won" | "lost"): string {
  const run = steps(board, state.asked);
  const grades = run.map((s) => SHARE_EMOJI[s.grade]).join("");
  const counts = [BOARD_SIZE, ...run.map((s) => popcount(s.after))].join(" → ");
  return `${grades}\n🐾 ${counts} ${outcome === "won" ? "🐭" : "💨"}`;
}

/** Sanitize state restored from the host: replay only scans that were legal at the time. */
export function restoreState(saved: unknown, board: Board, maxTries: number): State {
  const asked = (saved as State | null)?.asked;
  const clean: State = { asked: [] };
  if (!Array.isArray(asked)) return clean;
  for (const id of asked as unknown[]) {
    if (statusOf(board, clean, maxTries) !== "playing" || typeof id !== "string") break;
    const q = board.questionIndex(id);
    const { mask, locked } = position(board, clean);
    if (q < 0 || !board.allowed(mask, locked, q)) break;
    clean.asked.push(id);
  }
  return clean;
}
