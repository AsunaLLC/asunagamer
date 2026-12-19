/**
 * Purrcession's rules, DOM-free: pins, checks, marks and the score.
 *
 * A pin is a month index on the chart (0 = the first month shown). The player
 * places all four, presses Check (marks only), moves pins freely, then presses
 * Final check, which grades the board by how many months off each pin is.
 */
import { bandScore, grade } from "@purrhaps/play/grade";
import { percentLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import { EVENTS, type Puzzle, truths } from "./content";

/** Checks in a game; the last one is final. Keep in step with package.json purrhaps.maxTries. */
export const CHECKS = 2;
/** A pin this close (in months) is marked right. */
export const RIGHT_MONTHS = 6;
/** A pin this close is marked close; further is off. */
export const CLOSE_MONTHS = 24;
/** A pin scores 100 within this many months... */
export const EXACT_MONTHS = 1;
/** ...then loses this many points per month further, down to 0 (26 months off). */
export const PER_MONTH = 4;
/**
 * The chance line: a random bot that also reads the first check's marks gets an
 * accuracy of 27 or less in 9 games of 10 (difficulty.test.ts). That much is Knocked off.
 */
export const CHANCE_ACCURACY = 34;
/** An accuracy this high (about 7 months off on average) is Good. */
export const GOOD_ACCURACY = 75;

export type Mark = "right" | "close" | "off";

export interface State {
  /** Where each event's pin is (by payload order), or null while it's still in the tray. */
  pins: (number | null)[];
  /** The pins at each check, in order. */
  checks: number[][];
}

export function newState(): State {
  return { pins: Array<number | null>(EVENTS).fill(null), checks: [] };
}

const isMonth = (v: unknown, months: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < months;

/** Saved state from the host, sanitised: anything odd is dropped rather than trusted. */
export function restoreState(saved: unknown, puzzle: Puzzle): State {
  const months = puzzle.values.length;
  const state = newState();
  if (typeof saved !== "object" || saved === null) return state;
  const s = saved as Record<string, unknown>;
  if (Array.isArray(s.checks)) {
    for (const c of s.checks.slice(0, CHECKS)) {
      if (Array.isArray(c) && c.length === EVENTS && c.every((p) => isMonth(p, months))) state.checks.push([...(c as number[])]);
      else break;
    }
  }
  if (Array.isArray(s.pins) && s.pins.length === EVENTS) {
    state.pins = s.pins.map((p) => (isMonth(p, months) ? p : null));
  } else if (state.checks.length) state.pins = [...state.checks.at(-1)!];
  return state;
}

export const monthsOff = (pin: number, truth: number) => Math.abs(pin - truth);

export function markOf(months: number): Mark {
  return months <= RIGHT_MONTHS ? "right" : months <= CLOSE_MONTHS ? "close" : "off";
}

export function marks(pins: readonly number[], puzzle: Puzzle): Mark[] {
  const t = truths(puzzle);
  return pins.map((p, i) => markOf(monthsOff(p, t[i]!)));
}

/** One pin's accuracy: 100 within a month, then 4 points less per month off. */
export function pinAccuracy(months: number): number {
  return months <= EXACT_MONTHS ? 100 : Math.max(0, 100 - PER_MONTH * (months - EXACT_MONTHS));
}

/** The board's accuracy, the number on the result line: the four pins' mean, rounded. */
export function accuracy(pins: readonly number[], puzzle: Puzzle): number {
  const t = truths(puzzle);
  return Math.round(pins.reduce((sum, p, i) => sum + pinAccuracy(monthsOff(p, t[i]!)), 0) / pins.length);
}

/** 0 at the chance line or under, 60 (Good) at GOOD_ACCURACY, 100 when every pin is within a month. */
export function accuracyScore(acc: number): number {
  return bandScore(acc, CHANCE_ACCURACY, GOOD_ACCURACY);
}

export const isFinished = (state: State) => state.checks.length >= CHECKS;
export const checksLeft = (state: State) => Math.max(0, CHECKS - state.checks.length);
export const allPlaced = (pins: readonly (number | null)[]): pins is number[] => pins.every((p) => p !== null);

/** Press Check: records the current pins. Refuses (returns null) until every pin is placed, or once finished. */
export function check(state: State): State | null {
  if (isFinished(state) || !allPlaced(state.pins)) return null;
  return { pins: [...state.pins], checks: [...state.checks.map((c) => [...c]), [...state.pins]] };
}

/** Move one pin (or put it back in the tray with null). Free until the final check. */
export function movePin(state: State, event: number, month: number | null, puzzle: Puzzle): State {
  if (isFinished(state) || event < 0 || event >= EVENTS) return state;
  const months = puzzle.values.length;
  const pins = [...state.pins];
  pins[event] = month === null ? null : Math.max(0, Math.min(months - 1, Math.round(month)));
  return { ...state, pins };
}

const SQUARE: Record<Mark, string> = { right: SHARE_EMOJI.hit, close: SHARE_EMOJI.near, off: SHARE_EMOJI.miss };

/** The spoiler-free card: each check's marks, in card order. */
export function shareBody(state: State, puzzle: Puzzle, order: readonly number[]): string {
  const rows = state.checks.map((pins) => {
    const m = marks(pins, puzzle);
    return order.map((i) => SQUARE[m[i]!]).join("");
  });
  return `${PAW} ${rows.join(" > ")}`;
}

/** The host's result once the final check is in, else null. */
export function resultOf(state: State, puzzle: Puzzle, order: readonly number[]) {
  if (!isFinished(state)) return null;
  const final = state.checks[CHECKS - 1]!;
  const acc = accuracy(final, puzzle);
  return {
    ...grade({ score: accuracyScore(acc), perfect: acc === 100 }),
    tries: state.checks.length,
    scoreLabel: percentLabel(acc, "accuracy"),
    shareBody: shareBody(state, puzzle, order),
  };
}
