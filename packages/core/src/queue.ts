/**
 * The puzzle queue: days are assigned automatically, never by hand.
 *
 * Each puzzle day is one file, `content/daily/<queued>.json`, holding the
 * three puzzles Mewtex wrote for that day, played in order. The file name is
 * the `queued` UTC timestamp with `:` replaced by `-`, so the directory lists
 * in queue order. Days are numbered from #1 by that timestamp, so a new day
 * always joins the end of the queue. An unpublished day can be moved with
 * `order` (see QueuedDay): its place changes, its puzzles' ids don't.
 *
 * A game may come back on a later day, but never with the same answer or
 * the same content (see `findRepeats` in ./content).
 *
 * TEMPORARY (pre-launch): nothing locks a day once it has been played, so
 * removing a day renumbers days players may already have finished. Before a
 * real launch, published days must be pinned so the queue only grows at the end.
 */

/** Puzzles per day. Slots are numbered 1..PUZZLES_PER_DAY and played in order. */
export const PUZZLES_PER_DAY = 3;

export interface QueuedSlot {
  /** Game id: a `games/*` package's `purrhaps.id`. */
  game: string;
  /** Optional one-line pitch for this puzzle, replacing the game's default tagline. */
  tagline?: string;
  /** Game-specific payload. Only the game bundle interprets it. */
  puzzle: unknown;
}

export interface QueuedDay {
  /** ISO 8601 UTC timestamp, e.g. "2026-12-16T10:05:00Z". Orders the queue and names the day's puzzles. */
  queued: string;
  /**
   * Optional UTC timestamp that places the day in the queue instead of
   * `queued`, to move an unpublished day. Puzzle ids still come from
   * `queued`, so moving a day never changes them. Never move a published day.
   */
  order?: string;
  /** Mewtex's one-line dare for the day. Plain text. */
  note?: string;
  /** Exactly PUZZLES_PER_DAY puzzles, in play order. */
  puzzles: QueuedSlot[];
}

export interface ScheduledSlot extends QueuedSlot {
  /** Stable id for results and saved boards: see `makePuzzleId`. */
  puzzleId: string;
}

export interface ScheduledDay extends Omit<QueuedDay, "puzzles"> {
  puzzleNumber: number;
  puzzles: ScheduledSlot[];
}

/**
 * The id of a scheduled puzzle. A game's first puzzle is just its game id,
 * which is what every result saved before games could return is keyed by;
 * a returning game's later puzzles add the day's `queued` time.
 */
export function makePuzzleId(gameId: string, queued: string, first: boolean): string {
  return first ? gameId : `${gameId}@${queued}`;
}

/**
 * The puzzle (by its day's `queued`) that owns each game's bare id, frozen
 * at launch so that moving or removing a day never hands a game's bare id,
 * and the results and feedback saved under it, to a different puzzle. A game
 * not listed here gives its bare id to its earliest-queued puzzle.
 */
export const FIRST_PUZZLES: Readonly<Record<string, string>> = {
  "time-warp": "2026-12-16T00:01:00Z", "price-check": "2026-12-16T00:01:00Z", "shelf-esteem": "2026-12-16T00:01:00Z",
  "odd-one-out": "2026-12-16T00:02:00Z", ricochet: "2026-12-16T00:02:00Z", catwalk: "2026-12-16T00:02:00Z",
  "shedding-season": "2026-12-16T00:03:00Z", ranked: "2026-12-16T00:03:00Z", "fat-cat": "2026-12-16T00:03:00Z",
  "common-thread": "2026-12-16T00:04:00Z", purrjury: "2026-12-16T00:04:00Z", "wiki-pulse": "2026-12-16T10:59:48Z",
  "biscuit-beat": "2026-12-16T10:59:48Z", littermates: "2026-12-16T14:09:32Z", curiosity: "2026-12-16T14:09:32Z",
  "tabby-of-contents": "2026-12-16T14:09:33Z", slippurry: "2026-12-17T01:54:11Z", purrlap: "2026-12-17T01:54:12Z",
  purrcession: "2026-12-19T14:12:27Z", "sell-the-mews": "2026-12-19T14:53:39Z", "flip-stack": "2026-12-21T14:00:14Z",
  "milk-measure": "2026-12-21T14:00:15Z", "snug-fit": "2026-12-21T14:00:16Z", "leap-tiles": "2026-12-21T14:00:17Z",
};

export class QueueError extends Error {
  override name = "QueueError";
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const DAY_KEYS = new Set(["queued", "order", "note", "puzzles"]);
const SLOT_KEYS = new Set(["game", "tagline", "puzzle"]);
export const MAX_NOTE_LENGTH = 140;
export const MAX_TAGLINE_LENGTH = 140;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function extraKeys(json: Record<string, unknown>, allowed: Set<string>): string[] {
  return Object.keys(json).filter((key) => !allowed.has(key));
}

/** The file name a day queued at `queued` must have, e.g. "2026-12-16T10-05-00Z.json". */
export function dayFileName(queued: string): string {
  return `${queued.replaceAll(":", "-")}.json`;
}

function parseSlot(json: unknown, slot: number): QueuedSlot {
  const where = `puzzle ${slot}`;
  if (!isRecord(json)) throw new QueueError(`${where} must be an object`);
  const extra = extraKeys(json, SLOT_KEYS);
  if (extra.length) throw new QueueError(`${where}: unexpected field(s): ${extra.join(", ")}`);
  const { game, tagline, puzzle } = json;
  if (typeof game !== "string" || !SLUG.test(game)) throw new QueueError(`${where}: "game" must be a game id`);
  if (tagline !== undefined && (typeof tagline !== "string" || !tagline.trim() || tagline.length > MAX_TAGLINE_LENGTH)) {
    throw new QueueError(`${where}: "tagline" must be non-empty text of at most ${MAX_TAGLINE_LENGTH} characters`);
  }
  if (puzzle === undefined) throw new QueueError(`${where}: missing "puzzle"`);
  return { game, ...(tagline !== undefined ? { tagline } : {}), puzzle };
}

/** Validate one day file. `fileName` is its name in content/daily/. */
export function parseQueuedDay(json: unknown, fileName: string): QueuedDay {
  if (!isRecord(json)) throw new QueueError("day file must be an object");
  const extra = extraKeys(json, DAY_KEYS);
  if (extra.length) throw new QueueError(`unexpected field(s): ${extra.join(", ")}`);
  const { queued, order, note, puzzles } = json;
  if (typeof queued !== "string" || !TIMESTAMP.test(queued) || Number.isNaN(Date.parse(queued))) {
    throw new QueueError('"queued" must be a UTC timestamp like "2026-12-16T10:05:00Z"');
  }
  if (fileName !== dayFileName(queued)) {
    throw new QueueError(`file must be named ${dayFileName(queued)} (its "queued" time); days are assigned from the queue`);
  }
  if (order !== undefined && (typeof order !== "string" || !TIMESTAMP.test(order) || Number.isNaN(Date.parse(order)))) {
    throw new QueueError('"order" must be a UTC timestamp like "2026-12-16T10:05:00Z"');
  }
  if (note !== undefined && (typeof note !== "string" || !note.trim() || note.length > MAX_NOTE_LENGTH)) {
    throw new QueueError(`"note" must be non-empty text of at most ${MAX_NOTE_LENGTH} characters`);
  }
  if (!Array.isArray(puzzles) || puzzles.length !== PUZZLES_PER_DAY) {
    throw new QueueError(`"puzzles" must list exactly ${PUZZLES_PER_DAY} puzzles`);
  }
  const slots = puzzles.map((p, i) => parseSlot(p, i + 1));
  const games = slots.map((s) => s.game);
  const twice = games.find((g, i) => games.indexOf(g) !== i);
  if (twice) throw new QueueError(`game "${twice}" appears twice; a day's three puzzles use three different games`);
  return { queued, ...(order !== undefined ? { order } : {}), ...(note !== undefined ? { note } : {}), puzzles: slots };
}

/** Where a day sits in the queue: its `order`, or else its `queued` time. */
export const placeOf = (day: QueuedDay): string => day.order ?? day.queued;

/** Number the queue from #1 by place (`order`, else `queued`), earliest first. */
export function scheduleDays(days: readonly QueuedDay[]): ScheduledDay[] {
  const seen = new Set<string>();
  const places = new Set<string>();
  const earliest = new Map<string, string>();
  for (const day of days) {
    if (seen.has(day.queued)) throw new QueueError(`two days are queued at ${day.queued}`);
    seen.add(day.queued);
    if (places.has(placeOf(day))) throw new QueueError(`two days are placed at ${placeOf(day)}`);
    places.add(placeOf(day));
    for (const { game } of day.puzzles) {
      const was = earliest.get(game);
      if (was === undefined || Date.parse(day.queued) < Date.parse(was)) earliest.set(game, day.queued);
    }
  }
  const first = (game: string, queued: string) => (FIRST_PUZZLES[game] ?? earliest.get(game)) === queued;
  return [...days]
    .sort((a, b) => Date.parse(placeOf(a)) - Date.parse(placeOf(b)))
    .map((day, i) => ({
      ...day,
      puzzleNumber: i + 1,
      puzzles: day.puzzles.map((slot) => ({ ...slot, puzzleId: makePuzzleId(slot.game, day.queued, first(slot.game, day.queued)) })),
    }));
}
