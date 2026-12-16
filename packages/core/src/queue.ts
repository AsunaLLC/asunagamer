/**
 * The puzzle queue: days are assigned automatically, never by hand.
 *
 * Every game has one puzzle file, `content/daily/<game-id>.json`, with a
 * `queued` timestamp. Files are ordered by that timestamp (ties broken by game
 * id) and numbered from #1, so a newly added game always joins the end of the
 * queue, and removing a game shifts every later game one day earlier with no
 * gaps.
 *
 * TEMPORARY (pre-launch): nothing locks a day once it has been played, so
 * removing a game renumbers days players may already have finished. Before a
 * real launch, published days must be pinned so the queue only grows at the end.
 */

export interface QueuedPuzzle {
  /** Game id; must match the file name. */
  game: string;
  /** ISO 8601 UTC timestamp, e.g. "2026-12-16T10:05:00Z". Orders the queue. */
  queued: string;
  /** Game-specific payload. Only the game bundle interprets it. */
  puzzle: unknown;
}

export interface ScheduledPuzzle extends QueuedPuzzle {
  puzzleNumber: number;
}

export class QueueError extends Error {
  override name = "QueueError";
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?Z$/;
const KEYS = new Set(["game", "queued", "puzzle"]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Validate one puzzle file. `gameId` comes from its file name. */
export function parseQueuedPuzzle(json: unknown, gameId: string): QueuedPuzzle {
  if (/^\d+$/.test(gameId)) {
    throw new QueueError(
      "puzzle files are named after their game (<game-id>.json); days are assigned automatically from the queue",
    );
  }
  if (!SLUG.test(gameId)) throw new QueueError("file name must be a game id (lowercase slug)");
  if (!isRecord(json)) throw new QueueError("puzzle file must be an object");
  const extra = Object.keys(json).filter((key) => !KEYS.has(key));
  if (extra.length) throw new QueueError(`unexpected field(s): ${extra.join(", ")}`);
  if (json.game !== gameId) throw new QueueError(`"game" must be "${gameId}", matching the file name`);
  const { queued } = json;
  if (typeof queued !== "string" || !TIMESTAMP.test(queued) || Number.isNaN(Date.parse(queued))) {
    throw new QueueError('"queued" must be a UTC timestamp like "2026-12-16T10:05:00Z"');
  }
  if (json.puzzle === undefined) throw new QueueError('missing "puzzle"');
  return { game: gameId, queued, puzzle: json.puzzle };
}

/** Number the queue from #1: oldest `queued` first, ties broken by game id. */
export function scheduleQueue(items: readonly QueuedPuzzle[]): ScheduledPuzzle[] {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.game)) {
      throw new QueueError(`game "${item.game}" is queued twice. Every day must be a new game.`);
    }
    seen.add(item.game);
  }
  return [...items]
    .sort((a, b) => Date.parse(a.queued) - Date.parse(b.queued) || (a.game < b.game ? -1 : a.game > b.game ? 1 : 0))
    .map((item, i) => ({ ...item, puzzleNumber: i + 1 }));
}
