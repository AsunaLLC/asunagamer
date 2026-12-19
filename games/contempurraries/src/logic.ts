/**
 * Pure rules for Contempurraries. No DOM here, so it is easy to test.
 *
 * A web of dots shows who was alive at the same time as whom: a line joins two
 * dots whose people's lifetimes overlapped, and no line means they never did.
 * The player puts every name on a dot and checks; a check says only how many
 * of the pairs are right (a line where they overlapped, or no line where they
 * didn't). Any placement that reproduces the web wins, so a symmetric web is
 * never unfair.
 */
import { grade, type Graded, solveScore } from "@purrhaps/play/grade";
import { OUT_OF_TRIES, triesLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

/** Seven people: 21 pairs, and 5,040 ways to place them. */
export const PEOPLE = 7;
/** Dots sit on a 0..100 square. */
export const BOARD = 100;
/** Centres at least this far apart, so 44px dots never touch at 320px. */
export const MIN_DOT_GAP = 24;
/** Dots side by side (less than ROW_HEIGHT apart vertically) need this much room across for their name tags. */
export const ROW_HEIGHT = 20;
export const MIN_ROW_GAP = 30;
/** A line passes at least this far from every dot it doesn't join, so no line seems to touch a third dot. */
export const MIN_LINE_CLEARANCE = 11;

/** Names sit on 44px dots at 320px: keep them short ("Mozart", "Jane Austen"). */
export const MAX_NAME = 20;
const MIN_YEAR = -3000;
const MAX_YEAR = 2025;

export interface Person {
  /** Short slug, unique in the puzzle. */
  id: string;
  name: string;
  /** Birth and death years (CE; negative is BCE), from Wikidata P569 / P570. */
  born: number;
  died: number;
  /** Wikidata item id, e.g. "Q254", cited in the review. */
  wikidata: string;
}

export interface Dot {
  x: number;
  y: number;
}

export interface Puzzle {
  /** The cast. Their order here means nothing: the tray shows them alphabetically. */
  people: Person[];
  /** Where each dot is drawn. */
  dots: Dot[];
  /** The person id on each dot in the answer. The lines are derived from their dates. */
  answer: string[];
}

/** `board[dot]` is the index (into `people`) of the name on that dot, or null. */
export type Board = (number | null)[];

export interface State {
  /** Where the names sit right now. Moving them is free. */
  board: Board;
  /** Every check so far: a full board. */
  checks: number[][];
}

export type Status = "playing" | "won" | "lost";

// ------------------------------------------------------------ dates and lines

/** Lived at the same time: one was born before the other died. Same-year edges are rejected by the validator. */
export function overlaps(a: Pick<Person, "born" | "died">, b: Pick<Person, "born" | "died">): boolean {
  return Math.max(a.born, b.born) < Math.min(a.died, b.died);
}

/** Years by which two lifetimes overlap (positive) or miss each other (negative). Never zero in a valid puzzle. */
export function margin(a: Pick<Person, "born" | "died">, b: Pick<Person, "born" | "died">): number {
  return Math.min(a.died, b.died) - Math.max(a.born, b.born);
}

/**
 * Every two lives overlap, or miss, by at least this many years. Old- and
 * new-style calendars and year-end births can shift a date by a year, so a
 * one-year call is too fragile to grade.
 */
export const MIN_MARGIN = 2;

export const pairTotal = (n: number) => (n * (n - 1)) / 2;

/** Every unordered pair of dots, in a fixed order. */
export function dotPairs(n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) out.push([a, b]);
  return out;
}

/** The answer as people indices per dot. */
export function answerBoard(p: Puzzle): number[] {
  return p.answer.map((id) => p.people.findIndex((x) => x.id === id));
}

/** The web: `lines[a][b]` is true when dots a and b are joined. */
export function linesOf(p: Puzzle): boolean[][] {
  const ans = answerBoard(p);
  const n = p.dots.length;
  return Array.from({ length: n }, (_, a) =>
    Array.from({ length: n }, (_, b) => a !== b && overlaps(p.people[ans[a]!]!, p.people[ans[b]!]!)),
  );
}

/** Overlap between every two people, by people index. */
export function overlapMatrix(people: readonly Pick<Person, "born" | "died">[]): boolean[][] {
  return people.map((a, i) => people.map((b, j) => i !== j && overlaps(a, b)));
}

/** How many dot pairs a full board gets right: a line where its two people overlapped, or no line where they didn't. */
export function pairsRight(lines: boolean[][], overlap: boolean[][], board: readonly number[]): number {
  let right = 0;
  for (const [a, b] of dotPairs(board.length)) if (lines[a]![b] === overlap[board[a]!]![board[b]!]) right++;
  return right;
}

/** The pairs a full board gets wrong, as dot pairs (for the review). */
export function wrongPairs(lines: boolean[][], overlap: boolean[][], board: readonly number[]): [number, number][] {
  return dotPairs(board.length).filter(([a, b]) => lines[a]![b] !== overlap[board[a]!]![board[b]!]);
}

// ------------------------------------------------------------- validation

const isText = (s: unknown, max: number): s is string =>
  typeof s === "string" && s.trim() === s && s.length > 0 && s.length <= max && !/[\r\n]/.test(s);
const isYear = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= MIN_YEAR && (n as number) <= MAX_YEAR;

function isPerson(x: unknown): x is Person {
  if (typeof x !== "object" || x === null) return false;
  const { id, name, born, died, wikidata } = x as Record<string, unknown>;
  return (
    typeof id === "string" &&
    /^[a-z][a-z0-9-]{0,23}$/.test(id) &&
    isText(name, MAX_NAME) &&
    isYear(born) &&
    isYear(died) &&
    died - born >= 5 &&
    died - born <= 120 &&
    typeof wikidata === "string" &&
    /^Q[1-9][0-9]{0,9}$/.test(wikidata)
  );
}

function isDot(x: unknown): x is Dot {
  if (typeof x !== "object" || x === null) return false;
  const { x: px, y } = x as Record<string, unknown>;
  return typeof px === "number" && typeof y === "number" && px >= 0 && px <= BOARD && y >= 0 && y <= BOARD;
}

/** Distance from point p to the segment a-b. */
export function segmentDistance(p: Dot, a: Dot, b: Dot): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function connected(lines: boolean[][]): boolean {
  const seen = new Set([0]);
  const stack = [0];
  while (stack.length) {
    const a = stack.pop()!;
    lines[a]!.forEach((joined, b) => {
      if (joined && !seen.has(b)) {
        seen.add(b);
        stack.push(b);
      }
    });
  }
  return seen.size === lines.length;
}

/** Why a payload is unfit, or null when it is a valid puzzle. */
export function puzzleProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "not an object";
  const { people, dots, answer } = p as Record<string, unknown>;
  if (!Array.isArray(people) || people.length !== PEOPLE) return `needs ${PEOPLE} people`;
  if (!people.every(isPerson)) return "a person is malformed (id, name, born, died, wikidata)";
  const n = people.length;
  if (new Set(people.map((x) => x.id)).size !== n) return "person ids repeat";
  if (new Set(people.map((x) => x.wikidata)).size !== n) return "wikidata ids repeat";
  if (new Set(people.map((x) => x.name.toLowerCase())).size !== n) return "names repeat";
  if (!Array.isArray(dots) || dots.length !== n || !dots.every(isDot)) return "needs one dot per person, each on the 0..100 board";
  if (!Array.isArray(answer) || answer.length !== n || new Set(answer).size !== n || !answer.every((id) => people.some((x) => x.id === id)))
    return "answer must put every person on exactly one dot";
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(margin(people[i]!, people[j]!)) < MIN_MARGIN)
        return `${people[i]!.name} and ${people[j]!.name} overlap or miss by under ${MIN_MARGIN} years: too close to call`;
      const dx = Math.abs(dots[i]!.x - dots[j]!.x);
      const dy = Math.abs(dots[i]!.y - dots[j]!.y);
      if (Math.hypot(dx, dy) < MIN_DOT_GAP || (dy < ROW_HEIGHT && dx < MIN_ROW_GAP)) return `dots ${i} and ${j} are too close for their names`;
    }
  const puzzle = p as Puzzle;
  const lines = linesOf(puzzle);
  const edges = dotPairs(n).filter(([a, b]) => lines[a]![b]).length;
  if (edges === 0 || edges === pairTotal(n)) return "the web must have some lines and some gaps";
  if (!connected(lines)) return "the web must be connected";
  for (const [a, b] of dotPairs(n)) {
    if (!lines[a]![b]) continue;
    for (let c = 0; c < n; c++)
      if (c !== a && c !== b && segmentDistance(dots[c]!, dots[a]!, dots[b]!) < MIN_LINE_CLEARANCE)
        return `the line ${a}-${b} passes too close to dot ${c}`;
  }
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

// ------------------------------------------------------------- play

/** People indices in tray order: alphabetical, so the order gives nothing away. */
export function nameOrder(p: Puzzle): number[] {
  return p.people
    .map((x, i) => ({ i, key: x.name.toLowerCase() }))
    .sort((a, b) => a.key.localeCompare(b.key, "en"))
    .map((x) => x.i);
}

export const emptyBoard = (n: number): Board => Array<number | null>(n).fill(null);

export function isFull(board: Board): board is number[] {
  return board.every((x) => x !== null);
}

/** Pairs right for a full board of this puzzle. */
export function scoreBoard(p: Puzzle, board: readonly number[]): number {
  return pairsRight(linesOf(p), overlapMatrix(p.people), board);
}

export function statusOf(p: Puzzle, state: State, maxTries: number): Status {
  const total = pairTotal(p.dots.length);
  if (state.checks.some((c) => scoreBoard(p, c) === total)) return "won";
  return state.checks.length >= maxTries ? "lost" : "playing";
}

/** People not on any dot, in tray order. */
export function tray(p: Puzzle, state: State): number[] {
  return nameOrder(p).filter((i) => !state.board.includes(i));
}

/**
 * Put `person` on `dot`. Whoever was there swaps to where the moved one came from
 * (another dot, or back to the tray). Free, and never mutates.
 */
export function place(p: Puzzle, state: State, maxTries: number, person: number, dot: number): State {
  const n = p.dots.length;
  if (!(person >= 0 && person < n && dot >= 0 && dot < n) || statusOf(p, state, maxTries) !== "playing") return state;
  const from = state.board.indexOf(person);
  if (from === dot) return state;
  const board = [...state.board];
  const displaced = board[dot] ?? null;
  board[dot] = person;
  if (from !== -1) board[from] = displaced;
  return { board, checks: state.checks };
}

/** Take `person` off their dot, back to the tray. */
export function unplace(p: Puzzle, state: State, maxTries: number, person: number): State {
  const at = state.board.indexOf(person);
  if (at === -1 || statusOf(p, state, maxTries) !== "playing") return state;
  const board = [...state.board];
  board[at] = null;
  return { board, checks: state.checks };
}

const sameBoard = (a: Board, b: Board) => a.every((x, i) => x === b[i]);

/** Why the board can't be checked right now, or null if it can. */
export function checkBlocker(p: Puzzle, state: State, maxTries: number): "over" | "incomplete" | "repeat" | null {
  if (statusOf(p, state, maxTries) !== "playing") return "over";
  if (!isFull(state.board)) return "incomplete";
  if (state.checks.some((c) => sameBoard(c, state.board))) return "repeat";
  return null;
}

/** Spend a try to check the board. The names stay where they are. */
export function check(p: Puzzle, state: State, maxTries: number): State {
  if (checkBlocker(p, state, maxTries) !== null) return state;
  return { board: [...state.board], checks: [...state.checks, [...(state.board as number[])]] };
}

// ------------------------------------------------------------- scoring

/**
 * Attempts model: a win on the first check is Purrfect, falling evenly to 40
 * (Cleared) on the last check. Every loss scores 0; random placements almost
 * never match the web in 4 checks (the chance line).
 */
export function scoreOf(p: Puzzle, state: State, maxTries: number): Graded & { scoreLabel: string } {
  const used = state.checks.length;
  const graded = grade({ score: solveScore(statusOf(p, state, maxTries) === "won", used, 1, maxTries) });
  return { ...graded, scoreLabel: graded.outcome === "won" ? triesLabel(used, maxTries) : OUT_OF_TRIES };
}

/**
 * Spoiler-free: one row per check with ten squares filled in proportion to the
 * pairs right (never which pairs), then the count.
 */
export function shareBody(p: Puzzle, state: State, maxTries: number): string {
  const total = pairTotal(p.dots.length);
  const rows = state.checks.map((c) => {
    const right = scoreBoard(p, c);
    const filled = right === total ? 10 : Math.min(9, Math.floor((right / total) * 10));
    return `${SHARE_EMOJI.hit.repeat(filled)}${SHARE_EMOJI.miss.repeat(10 - filled)} ${right}/${total}`;
  });
  const won = statusOf(p, state, maxTries) === "won";
  const tail = won ? `Everyone on the right dot ${PAW}` : "Mewtex's web stays tangled 😿";
  return `${rows.join("\n")}\n${tail}`;
}

export function resultOf(p: Puzzle, state: State, maxTries: number): CompleteResult | null {
  const status = statusOf(p, state, maxTries);
  if (status === "playing") return null;
  return { ...scoreOf(p, state, maxTries), tries: Math.max(1, state.checks.length), shareBody: shareBody(p, state, maxTries) };
}

/** Sanitize state restored from the host: keep valid distinct checks up to the end of the game, and a valid board. */
export function restoreState(p: Puzzle, saved: unknown, maxTries: number): State {
  const n = p.dots.length;
  const raw = (typeof saved === "object" && saved !== null ? saved : {}) as Partial<Record<keyof State, unknown>>;
  const isBoard = (b: unknown): b is Board => {
    if (!Array.isArray(b) || b.length !== n) return false;
    if (!b.every((x) => x === null || (Number.isInteger(x) && x >= 0 && x < n))) return false;
    const placed = b.filter((x) => x !== null);
    return new Set(placed).size === placed.length;
  };
  let state: State = { board: emptyBoard(n), checks: [] };
  if (Array.isArray(raw.checks)) {
    for (const c of raw.checks as unknown[]) {
      if (!isBoard(c) || !isFull(c)) continue;
      const next = check(p, { board: [...c], checks: state.checks }, maxTries);
      if (next.checks.length > state.checks.length) state = next;
    }
  }
  const last = state.checks[state.checks.length - 1];
  const board = isBoard(raw.board) && statusOf(p, state, maxTries) === "playing" ? [...raw.board] : last ? [...last] : emptyBoard(n);
  return { board, checks: state.checks };
}

// ------------------------------------------------------------- quality

/** Placements of the answer's people that draw the same web (the web's symmetries). 1 means only the answer. */
export function symmetries(p: Puzzle): number {
  const lines = linesOf(p);
  const n = lines.length;
  let count = 0;
  const perm: number[] = [];
  const used = Array<boolean>(n).fill(false);
  const walk = (i: number) => {
    if (i === n) {
      count++;
      return;
    }
    for (let v = 0; v < n; v++) {
      if (used[v]) continue;
      let ok = true;
      for (let j = 0; j < i && ok; j++) ok = lines[i]![j] === lines[v]![perm[j]!];
      if (!ok) continue;
      used[v] = true;
      perm[i] = v;
      walk(i + 1);
      used[v] = false;
    }
  };
  walk(0);
  return count;
}

/** Pairs whose lives overlap, or miss, by at most `years`: the ones dates alone don't settle. */
export function closePairs(p: Puzzle, years: number): number {
  let close = 0;
  for (const [a, b] of dotPairs(p.people.length)) if (Math.abs(margin(p.people[a]!, p.people[b]!)) <= years) close++;
  return close;
}
