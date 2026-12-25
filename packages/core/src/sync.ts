/**
 * Merging a player's results across devices. Pure functions only: the web
 * app (and later the mobile app) does the network calls and storage.
 *
 * Results are identified by puzzle id (`puzzleIdOf`), never by day number:
 * a puzzle is played once, while (pre-launch) days can be renumbered.
 */
import { PROGRESS_RESET_AT } from "./day";
import { isPuzzleResult, type PuzzleResult, puzzleIdOf } from "./results";

const OPTIONAL = ["slot", "puzzleId", "gameTitle", "scoreLabel", "score", "perfect"] as const;

/**
 * Validate a result that came from outside this device (the sync server),
 * with the same rules as a stored result. Database nulls mean "absent".
 * Returns null for anything malformed rather than throwing, so one bad row
 * cannot block the rest of a player's history.
 */
export function parsePuzzleResult(json: unknown): PuzzleResult | null {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const raw = json as Record<string, unknown>;
  const candidate: Record<string, unknown> = {
    puzzleNumber: raw.puzzleNumber,
    gameId: raw.gameId,
    outcome: raw.outcome,
    tries: raw.tries,
    maxTries: raw.maxTries,
    shareBody: raw.shareBody,
    completedAt: raw.completedAt,
  };
  for (const key of OPTIONAL) {
    const value = raw[key];
    if (value !== null && value !== undefined) candidate[key] = key === "scoreLabel" ? String(value).trim() || undefined : value;
    if (candidate[key] === undefined) delete candidate[key];
  }
  return isPuzzleResult(candidate) ? candidate : null;
}

/**
 * True when `a` was finished strictly before `b`. Earliest wins, so a puzzle
 * replayed on a second device can never overwrite the first finish.
 */
export function finishedBefore(a: PuzzleResult, b: PuzzleResult): boolean {
  return Date.parse(a.completedAt) < Date.parse(b.completedAt);
}

/** Whether a result was finished after the pre-launch progress reset (PROGRESS_RESET_AT). */
export function sinceProgressReset(r: Pick<PuzzleResult, "completedAt">): boolean {
  return Date.parse(r.completedAt) >= Date.parse(PROGRESS_RESET_AT);
}

export interface SyncPlan {
  /** The merged history (earliest finish per puzzle). Write it to the device. */
  merged: PuzzleResult[];
  /** Results the account is missing, or holds a later finish for. Send them up. */
  upload: PuzzleResult[];
}

/** Combine this device's results with the account's: per puzzle, the earliest finish wins. */
export function planSync(local: readonly PuzzleResult[], remote: readonly PuzzleResult[]): SyncPlan {
  const best = new Map<string, PuzzleResult>();
  for (const r of remote) {
    const seen = best.get(puzzleIdOf(r));
    if (!seen || finishedBefore(r, seen)) best.set(puzzleIdOf(r), r);
  }
  const upload: PuzzleResult[] = [];
  for (const r of local) {
    const theirs = best.get(puzzleIdOf(r));
    if (!theirs || finishedBefore(r, theirs)) {
      best.set(puzzleIdOf(r), r);
      upload.push(r);
    }
  }
  return { merged: [...best.values()], upload };
}
