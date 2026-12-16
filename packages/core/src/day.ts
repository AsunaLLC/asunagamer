/**
 * Puzzle numbering.
 *
 * Every player plays puzzle #N on their own *local* calendar day, the same way
 * the classic daily word games work. Puzzle #1 is the epoch date below.
 * Never change the epoch after launch: it would renumber every puzzle.
 */
export const EPOCH_DATE = "2026-12-01";

const MS_PER_DAY = 86_400_000;
const EPOCH_UTC_MS = Date.UTC(2026, 11, 1);

function dayIndex(utcMidnightMs: number): number {
  return Math.round((utcMidnightMs - EPOCH_UTC_MS) / MS_PER_DAY) + 1;
}

/** Puzzle number for the player's local calendar date (DST-safe). */
export function puzzleNumberForLocalDate(date: Date = new Date()): number {
  return dayIndex(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

/** Puzzle number for the UTC calendar date of the given instant. */
export function puzzleNumberForUtcDate(date: Date = new Date()): number {
  return dayIndex(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/**
 * The highest puzzle number that may be published at `now`.
 *
 * The earliest time zone (UTC+14) is at most one calendar day ahead of UTC,
 * so publishing through "UTC date + 1" guarantees every player has their
 * puzzle, while leaking a future answer by at most ~a day.
 */
export function latestPublishablePuzzleNumber(now: Date = new Date()): number {
  return puzzleNumberForUtcDate(now) + 1;
}

/** ISO calendar date (YYYY-MM-DD) that puzzle `n` belongs to. */
export function dateForPuzzleNumber(n: number): string {
  return new Date(EPOCH_UTC_MS + (n - 1) * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Milliseconds until the player's next local midnight (when a new puzzle unlocks). */
export function msUntilNextLocalPuzzle(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** The `count` puzzle numbers before `today`, newest first (never below #1). */
export function recentPuzzleNumbers(today: number, count: number): number[] {
  const out: number[] = [];
  for (let n = today - 1; n >= 1 && out.length < count; n--) out.push(n);
  return out;
}
