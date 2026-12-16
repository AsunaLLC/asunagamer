import { dateForPuzzleNumber } from "@dg/core";

/** "Wed, Dec 16" for the player's current local date. Call in the browser only. */
export function formatToday(now = new Date()): string {
  return now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/** "Dec 15" for a puzzle's calendar date (formatted in UTC so it never shifts a day). */
export function formatPuzzleDate(puzzleNumber: number): string {
  return new Date(`${dateForPuzzleNumber(puzzleNumber)}T00:00:00Z`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
