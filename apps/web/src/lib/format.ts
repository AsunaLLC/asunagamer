import { dateForPuzzleNumber, puzzleStartsAt } from "@purrhaps/core";

/** "Wed, Dec 16": the (Pacific) calendar date a puzzle belongs to. */
export function formatPuzzleDate(puzzleNumber: number): string {
  return new Date(`${dateForPuzzleNumber(puzzleNumber)}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** When puzzle `n` unlocks in the player's own time zone, e.g. "4:00 PM". Browser only. */
export function formatLocalUnlockTime(puzzleNumber: number): string {
  return puzzleStartsAt(puzzleNumber).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
