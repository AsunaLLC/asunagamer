import { puzzleNumberAt } from "@purrhaps/core";

/**
 * TEMPORARY testing aid: the landing page's "Next day" button shifts the
 * whole site forward by whole puzzle days. Remove together with
 * PUBLISH_AHEAD_DAYS in scripts/assemble-cdn.ts.
 */
const SIMULATED_DAYS_KEY = "dg:dev:simulatedDays";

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
