/**
 * Pure rules for Purrabola. No DOM here, so it is easy to test.
 *
 * Mewtex juggles yarn to a looping beat: one throw on every beat of an
 * `beats`-long loop, round and round. A throw of height h on beat i lands h
 * beats later, wrapping past the end of the loop: on beat (i + h) mod beats.
 * Some beats' throws are fixed; the rest are blank. The player deals cards
 * from a hand (each card a height) onto the blanks, then presses Juggle.
 *
 * A run throws beat 0, beat 1, … in order and draws each ball's arc to the
 * beat it lands on. A throw that lands on a beat another ball already lands on
 * is a crash, and the run marks it (and the beats left with no ball). Every
 * beat must catch exactly one ball, so a run with no crash is a working
 * pattern (a valid juggling siteswap) and wins.
 * Each run costs a try; there are two. Placing and moving cards is free.
 *
 * The hand holds exactly the missing heights plus up to two decoys that fit
 * nowhere, and the validator demands exactly one way to complete the loop.
 */
import type { CompleteResult } from "@purrhaps/sdk";
import { grade, solveScore } from "@purrhaps/play/grade";
import { OUT_OF_TRIES, triesLabel } from "@purrhaps/play/labels";

export const MIN_BEATS = 5;
export const MAX_BEATS = 9;
export const MIN_HEIGHT = 1;
export const MAX_HEIGHT = 9;
export const MIN_BLANKS = 3;
export const MAX_BLANKS = 7;
export const MAX_DECOYS = 2;
/** Runs allowed: par (1, a solver needs no feedback) plus one spare. */
export const MAX_TRIES = 2;

/** The payload. `fixed[i]` is beat i's height, or null for a blank the player fills. */
export interface Puzzle {
  beats: number;
  fixed: (number | null)[];
  /** The cards to deal: every missing height, plus up to two decoys. */
  hand: number[];
  /** How many balls the finished pattern keeps in the air (its average height). Shown in the review. */
  balls: number;
}

/**
 * `slots[i]` is the index into `hand` of the card on blank beat i (null on
 * fixed beats and empty blanks). `runs` holds every juggled pattern (heights).
 */
export interface State {
  slots: (number | null)[];
  runs: number[][];
}

export type Status = "playing" | "won" | "lost";

/**
 * What a run did. `landings[i]` is where beat i's ball lands. `crashes` lists
 * every throw that lands where an earlier throw of the loop already lands, in
 * throw order; `empty` lists the beats no ball lands on. A run works when
 * nothing crashes (then nothing is empty either).
 */
export interface RunResult {
  ok: boolean;
  landings: number[];
  crashes: { throwBeat: number; landBeat: number; firstBeat: number }[];
  empty: number[];
}

const isInt = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x);

export const landing = (beat: number, height: number, beats: number) => (beat + height) % beats;

/** Throw beats 0, 1, … in order and see where every ball lands. */
export function juggle(pattern: readonly number[]): RunResult {
  const n = pattern.length;
  const caughtBy = new Map<number, number>();
  const landings: number[] = [];
  const crashes: RunResult["crashes"] = [];
  for (let i = 0; i < n; i++) {
    const at = landing(i, pattern[i]!, n);
    landings.push(at);
    const first = caughtBy.get(at);
    if (first !== undefined) crashes.push({ throwBeat: i, landBeat: at, firstBeat: first });
    else caughtBy.set(at, i);
  }
  const empty = [...Array(n).keys()].filter((b) => !caughtBy.has(b));
  return { ok: crashes.length === 0, landings, crashes, empty };
}

export const isValidPattern = (pattern: readonly number[]) => pattern.length > 0 && juggle(pattern).ok;

export const blanksOf = (p: Pick<Puzzle, "fixed">) => p.fixed.flatMap((h, i) => (h === null ? [i] : []));

/** Every distinct way to put hand cards (by height) on the blanks that makes a working pattern. */
export function completions(p: Pick<Puzzle, "beats" | "fixed" | "hand">, limit = Infinity): number[][] {
  const blanks = blanksOf(p);
  const counts = new Map<number, number>();
  for (const h of p.hand) counts.set(h, (counts.get(h) ?? 0) + 1);
  const heights = [...counts.keys()].sort((a, b) => a - b);
  const pattern = p.fixed.map((h) => h ?? 0);
  const taken = new Set<number>();
  for (let i = 0; i < p.beats; i++) {
    const h = p.fixed[i];
    if (h === null || h === undefined) continue;
    const at = landing(i, h, p.beats);
    if (taken.has(at)) return [];
    taken.add(at);
  }
  const out: number[][] = [];
  const walk = (k: number) => {
    if (out.length >= limit) return;
    if (k === blanks.length) {
      out.push([...pattern]);
      return;
    }
    const beat = blanks[k]!;
    for (const h of heights) {
      if (!counts.get(h)) continue;
      const at = landing(beat, h, p.beats);
      if (taken.has(at)) continue;
      counts.set(h, counts.get(h)! - 1);
      taken.add(at);
      pattern[beat] = h;
      walk(k + 1);
      taken.delete(at);
      counts.set(h, counts.get(h)! + 1);
    }
  };
  walk(0);
  return out;
}

/** Why a payload is unfit, or null when it is a fair puzzle. */
export function puzzleProblem(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null) return "expected an object";
  const p = raw as Record<string, unknown>;
  const n = p.beats;
  if (!isInt(n) || n < MIN_BEATS || n > MAX_BEATS) return `beats must be ${MIN_BEATS} to ${MAX_BEATS}`;
  if (!Array.isArray(p.fixed) || p.fixed.length !== n) return "fixed needs one entry per beat";
  if (!p.fixed.every((h) => h === null || (isInt(h) && h >= MIN_HEIGHT && h <= MAX_HEIGHT)))
    return `each fixed throw is null or a height ${MIN_HEIGHT} to ${MAX_HEIGHT}`;
  const blanks = p.fixed.filter((h) => h === null).length;
  if (blanks < MIN_BLANKS || blanks > MAX_BLANKS) return `a puzzle has ${MIN_BLANKS} to ${MAX_BLANKS} blanks`;
  if (!Array.isArray(p.hand) || !p.hand.every((h) => isInt(h) && h >= MIN_HEIGHT && h <= MAX_HEIGHT))
    return `hand cards are heights ${MIN_HEIGHT} to ${MAX_HEIGHT}`;
  if (p.hand.length < blanks || p.hand.length > blanks + MAX_DECOYS) return `the hand holds one card per blank plus at most ${MAX_DECOYS} decoys`;
  if (!isInt(p.balls)) return "balls must be a whole number";
  const puzzle = raw as Puzzle;
  const ways = completions(puzzle, 2);
  if (ways.length === 0) return "the hand can't complete the pattern";
  if (ways.length > 1) return "the hand completes the pattern in more than one way";
  const total = ways[0]!.reduce((a, b) => a + b, 0);
  if (total !== puzzle.balls * n) return `balls must be the average height (${total / n})`;
  return null;
}

export const isValidPuzzle = (raw: unknown): raw is Puzzle => puzzleProblem(raw) === null;

/** The one working pattern. Assumes a valid puzzle. */
export const solutionOf = (p: Puzzle): number[] => completions(p, 1)[0]!;

/** The rotation of a looping pattern that reads largest, so a rotated repeat counts as the same pattern. */
export function canonicalRotation(pattern: readonly number[]): string {
  let best = "";
  for (let r = 0; r < pattern.length; r++) {
    const s = [...pattern.slice(r), ...pattern.slice(0, r)].join("");
    if (s > best) best = s;
  }
  return best;
}

// ----------------------------------------------------------------- state

export const emptyState = (p: Puzzle): State => ({ slots: p.fixed.map(() => null), runs: [] });

export function restoreState(saved: unknown, p: Puzzle, maxTries: number): State {
  const fresh = emptyState(p);
  if (typeof saved !== "object" || saved === null) return fresh;
  const s = saved as Record<string, unknown>;
  const slots = fresh.slots;
  if (Array.isArray(s.slots) && s.slots.length === p.beats) {
    const used = new Set<number>();
    s.slots.forEach((c, i) => {
      if (p.fixed[i] === null && isInt(c) && c >= 0 && c < p.hand.length && !used.has(c)) {
        slots[i] = c;
        used.add(c);
      }
    });
  }
  const runs: number[][] = [];
  if (Array.isArray(s.runs)) {
    for (const r of s.runs) {
      if (runs.length >= maxTries) break;
      if (!Array.isArray(r) || r.length !== p.beats) break;
      if (!r.every((h, i) => isInt(h) && h >= MIN_HEIGHT && h <= MAX_HEIGHT && (p.fixed[i] === null || p.fixed[i] === h))) break;
      runs.push([...r]);
      if (juggle(r).ok) break;
    }
  }
  return { slots, runs };
}

export function statusOf(s: State, maxTries: number): Status {
  if (s.runs.some((r) => juggle(r).ok)) return "won";
  return s.runs.length >= maxTries ? "lost" : "playing";
}

/** The pattern on the board: fixed heights, placed cards, and 0 on empty blanks. */
export const patternOf = (p: Puzzle, s: State): number[] => p.fixed.map((h, i) => h ?? (s.slots[i] === null ? 0 : p.hand[s.slots[i]!]!));

export const isFull = (p: Puzzle, s: State) => p.fixed.every((h, i) => h !== null || s.slots[i] !== null);

/** Hand indices not on the board, in hand order. */
export const trayOf = (p: Puzzle, s: State) => p.hand.map((_, i) => i).filter((i) => !s.slots.includes(i));

/** Put card `card` on blank `beat`; a card already there swaps to where `card` was (or back to the hand). */
export function place(p: Puzzle, s: State, card: number, beat: number): State {
  if (p.fixed[beat] !== null || card < 0 || card >= p.hand.length) return s;
  const slots = [...s.slots];
  const from = slots.indexOf(card);
  const there = slots[beat] ?? null;
  if (from === beat) return s;
  if (from >= 0) slots[from] = there;
  slots[beat] = card;
  return { ...s, slots };
}

/** Take card `card` off the board, back to the hand. */
export function unplace(s: State, card: number): State {
  if (!s.slots.includes(card)) return s;
  return { ...s, slots: s.slots.map((c) => (c === card ? null : c)) };
}

export type RunBlocker = "incomplete" | "repeat" | "over";

/** Why Juggle can't run now, or null. */
export function runBlocker(p: Puzzle, s: State, maxTries: number): RunBlocker | null {
  if (statusOf(s, maxTries) !== "playing") return "over";
  if (!isFull(p, s)) return "incomplete";
  const pattern = patternOf(p, s);
  if (s.runs.some((r) => r.every((h, i) => h === pattern[i]))) return "repeat";
  return null;
}

/** Juggle the board: records the pattern as a run (costs a try). */
export function run(p: Puzzle, s: State, maxTries: number): State {
  if (runBlocker(p, s, maxTries) !== null) return s;
  return { ...s, runs: [...s.runs, patternOf(p, s)] };
}

// --------------------------------------------------------------- scoring

/** Attempts model: run 1 = 100 (Purrfect), falling to 40 (Cleared) on the last run. */
export function scoreFor(runs: number, maxTries = MAX_TRIES): number {
  return solveScore(true, runs, 1, maxTries);
}

export function shareBody(s: State, p: Puzzle, won: boolean): string {
  const marks = s.runs.map((r) => (juggle(r).ok ? "🧶" : "💥")).join("");
  const gaps = p.fixed.filter((h) => h === null).length;
  const line = won ? (s.runs.length === 1 ? "Caught every ball on the first run." : "Kept the yarn up in the end.") : "Yarn everywhere. Mewtex is smug.";
  return `🐾 ${p.beats} beats, ${gaps} gaps\n${marks}\n${line}`;
}

/** The full result once the game is over, or null while playing. */
export function resultOf(s: State, p: Puzzle, maxTries: number): CompleteResult | null {
  const status = statusOf(s, maxTries);
  if (status === "playing") return null;
  const tries = s.runs.length;
  const won = status === "won";
  const graded = grade({ score: won ? scoreFor(tries, maxTries) : 0, perfect: won && tries === 1 });
  return { ...graded, tries, scoreLabel: won ? triesLabel(tries, maxTries) : OUT_OF_TRIES, shareBody: shareBody(s, p, won) };
}

// --------------------------------------------------------------- quality

/**
 * The chance that filling the gaps left to right, each with a random card
 * whose ball lands on a beat nothing has claimed yet (counting right, but
 * never planning ahead), deals the one working pattern. Puzzles where this
 * plodding works often are too easy (see difficulty.test.ts).
 */
export function greedyOdds(p: Puzzle): number {
  const n = p.beats;
  const blanks = blanksOf(p);
  const claimed = new Set<number>();
  p.fixed.forEach((h, i) => h !== null && claimed.add(landing(i, h, n)));
  const hand = [...p.hand];
  const walk = (k: number): number => {
    if (k === blanks.length) return 1;
    const b = blanks[k]!;
    const fits = hand.map((h, i) => [h, i] as const).filter(([h]) => h > 0 && !claimed.has(landing(b, h, n)));
    if (fits.length === 0) return 0;
    let odds = 0;
    for (const [h, i] of fits) {
      hand[i] = 0;
      claimed.add(landing(b, h, n));
      odds += walk(k + 1) / fits.length;
      claimed.delete(landing(b, h, n));
      hand[i] = h;
    }
    return odds;
  };
  return walk(0);
}

/** How many different ways the hand can be dealt onto the gaps (cards of one height are alike). */
export function dealCount(p: Pick<Puzzle, "fixed" | "hand">): number {
  const counts = new Map<number, number>();
  for (const h of p.hand) counts.set(h, (counts.get(h) ?? 0) + 1);
  const left = [...counts.values()];
  const walk = (k: number): number => {
    if (k === 0) return 1;
    let total = 0;
    for (let i = 0; i < left.length; i++) {
      if (!left[i]) continue;
      left[i]!--;
      total += walk(k - 1);
      left[i]!++;
    }
    return total;
  };
  return walk(blanksOf(p).length);
}

/** Fewest ways to deal the hand, so two blind runs almost never find the answer. */
export const MIN_DEALS = 120;

/** Daily puzzles: plodding left to right must rarely work (difficulty.test.ts gates the generator at 5%). */
export const MAX_GREEDY_ODDS = 0.1;

/** Problems that make a valid puzzle too easy to ship, or [] when it is fine. */
export function qualityProblems(p: Puzzle): string[] {
  const out: string[] = [];
  const blanks = blanksOf(p).length;
  if (p.beats < 6) out.push("use at least 6 beats");
  if (blanks < 4) out.push("leave at least 4 gaps");
  if (blanks === p.beats) out.push("keep at least one throw fixed");
  if (p.hand.length === blanks) out.push("add at least one decoy card");
  const deals = dealCount(p);
  if (deals < MIN_DEALS) out.push(`the hand can only be dealt ${deals} ways (min ${MIN_DEALS}): use more different heights`);
  const odds = greedyOdds(p);
  if (odds > MAX_GREEDY_ODDS) out.push(`filling the gaps in order without planning works ${(odds * 100).toFixed(0)}% of the time (max ${MAX_GREEDY_ODDS * 100}%)`);
  return out;
}
