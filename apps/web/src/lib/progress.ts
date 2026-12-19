import { dayTier as tierOfDay, type PuzzleResult, type PuzzleStatus, type ScoreTier, type SlotSummary } from "@purrhaps/core";
import { BASE_PATH } from "./config";
import { getResultStore } from "./storage";

/** Where the player stands on one of the day's puzzles. Slots are played in order. */
export interface SlotProgress {
  summary: SlotSummary;
  status: PuzzleStatus;
  result: PuzzleResult | null;
  /** An earlier puzzle of the day isn't finished yet. */
  locked: boolean;
}

/**
 * Read the player's progress through a day's puzzles. Browser only (localStorage).
 * Results are found by puzzle id and placed on this day and slot, wherever the
 * queue had the puzzle when it was played.
 */
export function readDayProgress(puzzleNumber: number, puzzles: readonly SlotSummary[]): SlotProgress[] {
  const store = getResultStore();
  let open = true;
  return puzzles.map((summary) => {
    const saved = store.get(summary.puzzleId);
    const result = saved && { ...saved, puzzleNumber, slot: summary.slot };
    const progress = { summary, status: store.status(summary.puzzleId), result, locked: !open };
    if (!result) open = false;
    return progress;
  });
}

/** The first unfinished slot, or null when the whole day is done. */
export function nextSlot(progress: readonly SlotProgress[]): number | null {
  return progress.find((p) => !p.result)?.summary.slot ?? null;
}

export function dayComplete(progress: readonly SlotProgress[]): boolean {
  return progress.length > 0 && progress.every((p) => p.result);
}

/** A finished day's tier (core `dayTier`, the Purr Meter's colour); null until all its puzzles are done. */
export function dayTier(progress: readonly SlotProgress[]): ScoreTier | null {
  if (!dayComplete(progress)) return null;
  return tierOfDay(progress.map((p) => p.result!));
}

/**
 * Path to one of a day's puzzles, without the base path: for next/link, which
 * adds `basePath` itself. Omitting the number keeps the link working across
 * midnight.
 */
export function playPath(slot: number, puzzleNumber?: number): string {
  const n = puzzleNumber === undefined ? "" : `n=${puzzleNumber}&`;
  return `/play/?${n}p=${slot}`;
}

/**
 * Full URL path to one of a day's puzzles, for a plain <a> (full load), used
 * because the play page reads its query only on mount. Never pass this to
 * next/link: it would get the base path twice.
 */
export function playHref(slot: number, puzzleNumber?: number): string {
  return `${BASE_PATH}${playPath(slot, puzzleNumber)}`;
}
