import { PUZZLES_PER_DAY, puzzleNumberAt } from "@purrhaps/core";

/** The puzzle number the site should show right now. Browser only. */
export function currentPuzzleNumber(): number {
  return puzzleNumberAt(new Date());
}

/**
 * Parse an explicit `?n=<puzzleNumber>` query parameter for the game browser.
 * Returns null when absent or invalid so `/play/` falls back to today's puzzle.
 */
export function parseRequestedPuzzleNumber(search: string): number | null {
  const raw = new URLSearchParams(search).get("n");
  if (raw === null || !/^[1-9][0-9]*$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

/** Parse `?p=<slot>` (1..PUZZLES_PER_DAY): which of the day's puzzles to open. Null when absent or invalid. */
export function parseRequestedSlot(search: string): number | null {
  const raw = new URLSearchParams(search).get("p");
  if (raw === null || !/^[1-9]$/.test(raw)) return null;
  const slot = Number(raw);
  return slot <= PUZZLES_PER_DAY ? slot : null;
}

/**
 * TEMPORARY development aid: `?unlock=1` opens any puzzle of a day without
 * finishing the earlier ones first. Used by the "Browse all games" page
 * (app/all-games/); remove with it.
 */
export function parseUnlockAll(search: string): boolean {
  return new URLSearchParams(search).get("unlock") === "1";
}
