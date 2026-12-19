/**
 * Pure rules for Furlcrum (game id `seesaw`). No DOM here, so it is easy to test.
 *
 * A seesaw has three numbered seats on each side of the middle. Every cat must sit on a seat, one
 * cat per seat. A cat pushes its weight times its seat number (seat 3 is three times as far from
 * the middle as seat 1). The seesaw balances when both sides push the same. Each check spends a
 * try and shows which way the seesaw tips, and by how much.
 */
import { grade, solveScore } from "@purrhaps/play/grade";
import { OUT_OF_TRIES, triesLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";

/** Seats on each side of the middle, numbered 1 (nearest) to 3 (the end). */
export const SEATS_PER_SIDE = 3;
/** Seats in all. Seat index 0..2 is the left side (seat 3, 2, 1 from the end), 3..5 the right (seat 1, 2, 3). */
export const SEAT_COUNT = SEATS_PER_SIDE * 2;
export const MIN_CATS = 5;
export const MAX_CATS = SEAT_COUNT;
export const MAX_WEIGHT = 12;

export interface Puzzle {
  /** Each cat's weight, in the order the cats wait in the tray. */
  weights: number[];
}

/** `seating[seat]` is the cat (an index into `weights`) on that seat, or null. */
export type Seating = (number | null)[];

export interface State {
  /** Where the cats sit right now. Moving them is free. */
  seats: Seating;
  /** Every check so far: a full seating. */
  checks: number[][];
}

export type Status = "playing" | "won" | "lost";
export type Side = "left" | "right";

/** The seat's number as printed on the seesaw (1 nearest the middle). */
export function seatNumber(seat: number): number {
  return seat < SEATS_PER_SIDE ? SEATS_PER_SIDE - seat : seat - SEATS_PER_SIDE + 1;
}

export function sideOf(seat: number): Side {
  return seat < SEATS_PER_SIDE ? "left" : "right";
}

/** The seat's lever: its number, negative on the left. */
export function lever(seat: number): number {
  return sideOf(seat) === "left" ? -seatNumber(seat) : seatNumber(seat);
}

/** The seat index for a side and a seat number. */
export function seatAt(side: Side, n: number): number {
  return side === "left" ? SEATS_PER_SIDE - n : SEATS_PER_SIDE + n - 1;
}

const isInt = (n: unknown): n is number => Number.isInteger(n);

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const { weights } = p as Record<string, unknown>;
  return (
    Array.isArray(weights) &&
    weights.length >= MIN_CATS &&
    weights.length <= MAX_CATS &&
    weights.every((w) => isInt(w) && w >= 1 && w <= MAX_WEIGHT) &&
    solutions({ weights: weights as number[] }).length > 0
  );
}

/** How much the seesaw tips: positive tips right (the right side pushes more), negative left, 0 balances. */
export function tilt(puzzle: Puzzle, seating: readonly (number | null)[]): number {
  let t = 0;
  seating.forEach((cat, seat) => {
    if (cat !== null && cat !== undefined) t += (puzzle.weights[cat] ?? 0) * lever(seat);
  });
  return t;
}

/** How hard each side pushes. */
export function pushes(puzzle: Puzzle, seating: readonly (number | null)[]): { left: number; right: number } {
  let left = 0;
  let right = 0;
  seating.forEach((cat, seat) => {
    if (cat === null || cat === undefined) return;
    const push = (puzzle.weights[cat] ?? 0) * seatNumber(seat);
    if (sideOf(seat) === "left") left += push;
    else right += push;
  });
  return { left, right };
}

/** What the seesaw looks like: the weight on each seat (0 for empty). Cats of the same weight look the same. */
export function boardKey(puzzle: Puzzle, seating: readonly (number | null)[]): string {
  return seating.map((cat) => (cat === null || cat === undefined ? 0 : (puzzle.weights[cat] ?? 0))).join(",");
}

const seatingsCache = new Map<number, number[][]>();

/** Every way to seat all the cats (each cat on its own seat), with -1 for an empty seat. Don't mutate the result. */
export function allSeatings(cats: number): number[][] {
  const cached = seatingsCache.get(cats);
  if (cached) return cached;
  const out: number[][] = [];
  const seats: Seating = Array<number | null>(SEAT_COUNT).fill(null);
  const go = (cat: number) => {
    if (cat === cats) {
      out.push(seats.map((s) => (s === null ? -1 : s)));
      return;
    }
    for (let s = 0; s < SEAT_COUNT; s++) {
      if (seats[s] !== null) continue;
      seats[s] = cat;
      go(cat + 1);
      seats[s] = null;
    }
  };
  go(0);
  seatingsCache.set(cats, out);
  return out;
}

/** -1 marks an empty seat in the enumerations above; turn it into a Seating. */
export const toSeating = (s: readonly number[]): Seating => s.map((c) => (c < 0 ? null : c));

const solutionCache = new Map<string, number[][]>();

/** Every balanced seesaw, one seating per distinct look (cats of the same weight are interchangeable). */
export function solutions(puzzle: Puzzle): number[][] {
  const key = puzzle.weights.join(",");
  const hit = solutionCache.get(key);
  if (hit) return hit;
  const seen = new Set<string>();
  const out: number[][] = [];
  for (const s of allSeatings(puzzle.weights.length)) {
    const seating = toSeating(s);
    if (tilt(puzzle, seating) !== 0) continue;
    const k = boardKey(puzzle, seating);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  solutionCache.set(key, out);
  return out;
}

/** The share of all seatings that balance: what a random seating's chance is, per check. */
export function chancePerCheck(puzzle: Puzzle): number {
  const all = allSeatings(puzzle.weights.length);
  return all.filter((s) => tilt(puzzle, toSeating(s)) === 0).length / all.length;
}

/**
 * The obvious first try: heaviest cat first, each onto whichever free seat leaves the seesaw most
 * level (ties to the seat nearest the left end). A puzzle this solves is too easy.
 */
export function greedySeating(puzzle: Puzzle): Seating {
  const order = puzzle.weights.map((_, i) => i).sort((a, b) => puzzle.weights[b]! - puzzle.weights[a]! || a - b);
  const seats: Seating = Array<number | null>(SEAT_COUNT).fill(null);
  let t = 0;
  for (const cat of order) {
    let best = -1;
    let bestAbs = Infinity;
    for (let s = 0; s < SEAT_COUNT; s++) {
      if (seats[s] !== null) continue;
      const v = Math.abs(t + puzzle.weights[cat]! * lever(s));
      if (v < bestAbs) {
        bestAbs = v;
        best = s;
      }
    }
    seats[best] = cat;
    t += puzzle.weights[cat]! * lever(best);
  }
  return seats;
}

export const emptySeating = (): Seating => Array<number | null>(SEAT_COUNT).fill(null);

const isSeat = (n: unknown): n is number => isInt(n) && n >= 0 && n < SEAT_COUNT;

function isSeating(s: unknown, cats: number): s is Seating {
  if (!Array.isArray(s) || s.length !== SEAT_COUNT) return false;
  if (!s.every((x) => x === null || (isInt(x) && x >= 0 && x < cats))) return false;
  const placed = s.filter((x) => x !== null);
  return new Set(placed).size === placed.length;
}

/** Every cat has a seat. */
export function isFull(puzzle: Puzzle, seating: Seating): boolean {
  return seating.filter((x) => x !== null).length === puzzle.weights.length;
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (state.checks.some((c) => tilt(puzzle, toSeating(c)) === 0)) return "won";
  return state.checks.length >= maxTries ? "lost" : "playing";
}

/** Cats not on a seat yet, in tray order. */
export function waiting(state: State, puzzle: Puzzle): number[] {
  return puzzle.weights.map((_, i) => i).filter((cat) => !state.seats.includes(cat));
}

/**
 * Put `cat` on `seat`. A cat already there swaps to where the moved one came from (another seat,
 * or back to the tray). Free, and never mutates.
 */
export function place(state: State, puzzle: Puzzle, maxTries: number, cat: number, seat: number): State {
  if (!isInt(cat) || cat < 0 || cat >= puzzle.weights.length || !isSeat(seat)) return state;
  if (statusOf(state, puzzle, maxTries) !== "playing") return state;
  const from = state.seats.indexOf(cat);
  if (from === seat) return state;
  const seats = [...state.seats];
  const displaced = seats[seat] ?? null;
  seats[seat] = cat;
  if (from !== -1) seats[from] = displaced;
  return { seats, checks: state.checks };
}

/** Take `cat` off its seat, back to the tray. */
export function unseat(state: State, puzzle: Puzzle, maxTries: number, cat: number): State {
  const at = state.seats.indexOf(cat);
  if (at === -1 || statusOf(state, puzzle, maxTries) !== "playing") return state;
  const seats = [...state.seats];
  seats[at] = null;
  return { seats, checks: state.checks };
}

/** Why the seesaw can't be checked right now, or null if it can. */
export function checkBlocker(state: State, puzzle: Puzzle, maxTries: number): "over" | "incomplete" | "repeat" | null {
  if (statusOf(state, puzzle, maxTries) !== "playing") return "over";
  if (!isFull(puzzle, state.seats)) return "incomplete";
  const key = boardKey(puzzle, state.seats);
  if (state.checks.some((c) => boardKey(puzzle, toSeating(c)) === key)) return "repeat";
  return null;
}

/** Spend a try to check the seesaw. The cats stay where they are. */
export function check(state: State, puzzle: Puzzle, maxTries: number): State {
  if (checkBlocker(state, puzzle, maxTries) !== null) return state;
  const seating = state.seats.map((c) => (c === null ? -1 : c));
  return { seats: [...state.seats], checks: [...state.checks, seating] };
}

/** A balanced seesaw that moves as few of the player's cats as possible: the answer shown after a loss. */
export function nearestSolution(puzzle: Puzzle, seating: Seating): number[] {
  const all = allSeatings(puzzle.weights.length)
    .map((s) => toSeating(s))
    .filter((s) => tilt(puzzle, s) === 0);
  let best = all[0]!;
  let bestMoved = Infinity;
  for (const s of all) {
    const moved = s.filter((cat, seat) => cat !== null && seating[seat] !== cat).length;
    if (moved < bestMoved) {
      bestMoved = moved;
      best = s;
    }
  }
  return best.map((c) => (c === null ? -1 : c));
}

/** How a check went, in words: "Tips left by 6" or "Balanced". */
export function tiltText(t: number): string {
  if (t === 0) return "Balanced";
  return `Tips ${t < 0 ? "left" : "right"} by ${Math.abs(t)}`;
}

export interface Score {
  score: number;
  perfect: boolean;
  scoreLabel: string;
}

/** Attempts model: balanced on check 1 is 100, then 80, 60 and 40 on the last of four; never balanced is 0. */
export function scoreOf(state: State, puzzle: Puzzle, maxTries: number): Score {
  const won = statusOf(state, puzzle, maxTries) === "won";
  const used = Math.max(1, state.checks.length);
  return {
    score: solveScore(won, used, 1, maxTries),
    perfect: won && used === 1,
    scoreLabel: won ? triesLabel(used, maxTries) : OUT_OF_TRIES,
  };
}

/** Share marks: which way each check tipped, and the balance at the end. Spoiler-free: no weights, no seats. */
export const SHARE_MARKS = { left: "⬅️", right: "➡️", level: "⚖️", won: "🐾", lost: "😿", cat: "🐈" } as const;

/** One line per check: tipped left, tipped right, or balanced. */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const marks = state.checks.map((c) => {
    const t = tilt(puzzle, toSeating(c));
    return t === 0 ? SHARE_MARKS.level : t < 0 ? SHARE_MARKS.left : SHARE_MARKS.right;
  });
  const won = statusOf(state, puzzle, maxTries) === "won";
  const line = won ? `${SHARE_MARKS.cat} Every cat seated, not a wobble ${SHARE_MARKS.won}` : `${SHARE_MARKS.cat} The cats are still wobbling ${SHARE_MARKS.lost}`;
  return `${marks.join(" ")}\n${line}`;
}

export function resultOf(state: State, puzzle: Puzzle, maxTries: number): CompleteResult {
  const { score, perfect, scoreLabel } = scoreOf(state, puzzle, maxTries);
  return {
    ...grade({ score, perfect }),
    tries: Math.min(maxTries, Math.max(1, state.checks.length)),
    shareBody: shareBody(state, puzzle, maxTries),
    scoreLabel,
  };
}

/** Sanitize state restored from the host: keep valid, distinct checks up to the end of the game, and a valid seating. */
export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const raw = (typeof saved === "object" && saved !== null ? saved : {}) as Partial<Record<keyof State, unknown>>;
  const cats = puzzle.weights.length;
  let state: State = { seats: emptySeating(), checks: [] };
  if (Array.isArray(raw.checks)) {
    for (const c of raw.checks as unknown[]) {
      if (!Array.isArray(c)) continue;
      const seating = (c as unknown[]).map((x) => (x === -1 ? null : x));
      if (!isSeating(seating, cats) || !isFull(puzzle, seating)) continue;
      const next = check({ seats: seating, checks: state.checks }, puzzle, maxTries);
      if (next.checks.length > state.checks.length) state = next;
    }
  }
  const last = state.checks.at(-1);
  const seats =
    isSeating(raw.seats, cats) && statusOf(state, puzzle, maxTries) === "playing" ? [...raw.seats] : last ? toSeating(last) : emptySeating();
  return { seats, checks: state.checks };
}
