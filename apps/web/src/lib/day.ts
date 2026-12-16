import { PUZZLES_PER_DAY, puzzleNumberAt } from "@purrhaps/core";

/**
 * TEMPORARY testing aid: the landing page's "Next day" button shifts the
 * whole site forward by whole puzzle days. Remove together with
 * PUBLISH_AHEAD_DAYS in scripts/assemble-cdn.ts.
 */
export const SIMULATED_DAYS_KEY = "dg:dev:simulatedDays";

export function getSimulatedDays(): number {
  try {
    const n = Number(window.localStorage.getItem(SIMULATED_DAYS_KEY));
    return Number.isInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function setSimulatedDays(days: number): void {
  try {
    if (days > 0) window.localStorage.setItem(SIMULATED_DAYS_KEY, String(days));
    else window.localStorage.removeItem(SIMULATED_DAYS_KEY);
  } catch {
    // Storage unavailable: the simulator simply doesn't persist.
  }
}

/** The puzzle number the site should show right now. Browser only. */
export function currentPuzzleNumber(): number {
  return puzzleNumberAt(new Date()) + getSimulatedDays();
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
