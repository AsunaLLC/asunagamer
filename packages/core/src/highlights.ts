/**
 * The Stats section's highlights: the Purr Meter over recent days and the
 * player's personal bests. Pure and DOM-free; pass results placed on the
 * current queue (`ResultStore.forgetStale`), like the streaks.
 */
import { dayMeter } from "./meter";
import { PUZZLES_PER_DAY } from "./queue";
import { type PuzzleResult, scoreTier, type ScoreTier, slotOf } from "./results";

/** How many days the Purr Meter trend looks back, today included. */
export const TREND_DAYS = 30;

export interface TrendPoint {
  puzzleNumber: number;
  /** The day's Purr Meter total, or null when nothing was finished that day. */
  total: number | null;
  /** All of the day's puzzles are finished. */
  done: boolean;
  tier: ScoreTier | null;
}

/**
 * One point a day for the last `days` days through `today`, oldest first.
 * Days before puzzle #1 don't exist, so a young queue gives fewer points.
 */
export function meterTrend(
  results: readonly PuzzleResult[],
  today: number,
  days: number = TREND_DAYS,
  puzzlesPerDay: number = PUZZLES_PER_DAY,
): TrendPoint[] {
  const byDay = new Map<number, PuzzleResult[]>();
  for (const r of results) byDay.set(r.puzzleNumber, [...(byDay.get(r.puzzleNumber) ?? []), r]);
  const points: TrendPoint[] = [];
  for (let n = Math.max(1, today - days + 1); n <= today; n++) {
    const rs = byDay.get(n);
    if (!rs) {
      points.push({ puzzleNumber: n, total: null, done: false, tier: null });
      continue;
    }
    const meter = dayMeter(rs, puzzlesPerDay);
    points.push({ puzzleNumber: n, total: meter.total, done: meter.done, tier: meter.tier });
  }
  return points;
}

export interface PersonalBests {
  /** The highest Purr Meter total of a finished day (the first day to reach it). Null before a day is finished. */
  bestDay: { puzzleNumber: number; total: number; tier: ScoreTier } | null;
  /** Most Purrfect results back to back, in play order (day, then slot). */
  purrfectRun: number;
  /** The Purrfect run still going: it ends with the latest result. */
  currentPurrfectRun: number;
}

export function personalBests(results: readonly PuzzleResult[], puzzlesPerDay: number = PUZZLES_PER_DAY): PersonalBests {
  const byDay = new Map<number, PuzzleResult[]>();
  for (const r of results) byDay.set(r.puzzleNumber, [...(byDay.get(r.puzzleNumber) ?? []), r]);
  let bestDay: PersonalBests["bestDay"] = null;
  for (const n of [...byDay.keys()].sort((a, b) => a - b)) {
    const meter = dayMeter(byDay.get(n)!, puzzlesPerDay);
    if (!meter.done || !meter.tier) continue;
    if (!bestDay || meter.total > bestDay.total) bestDay = { puzzleNumber: n, total: meter.total, tier: meter.tier };
  }

  const ordered = [...results].sort((a, b) => a.puzzleNumber - b.puzzleNumber || slotOf(a) - slotOf(b));
  let run = 0;
  let purrfectRun = 0;
  for (const r of ordered) {
    run = scoreTier(r) === "purrfect" ? run + 1 : 0;
    purrfectRun = Math.max(purrfectRun, run);
  }
  return { bestDay, purrfectRun, currentPurrfectRun: run };
}
