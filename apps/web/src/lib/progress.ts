import { type PuzzleResult, type PuzzleStatus, type SlotSummary } from "@purrhaps/core";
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

/** Read the player's progress through a day's puzzles. Browser only (localStorage). */
export function readDayProgress(puzzleNumber: number, puzzles: readonly SlotSummary[]): SlotProgress[] {
  const store = getResultStore();
  let open = true;
  return puzzles.map((summary) => {
    store.forgetStale(puzzleNumber, summary.slot, summary.game.id);
    const result = store.get(puzzleNumber, summary.slot);
    const progress = { summary, status: store.status(puzzleNumber, summary.slot), result, locked: !open };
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

/**
 * Link to one of a day's puzzles. `today` omits the number so the link keeps
 * working across midnight. A plain <a> (full load) is used because the play
 * page reads its query only on mount.
 */
export function playHref(slot: number, puzzleNumber?: number): string {
  const n = puzzleNumber === undefined ? "" : `n=${puzzleNumber}&`;
  return `${BASE_PATH}/play/?${n}p=${slot}`;
}
