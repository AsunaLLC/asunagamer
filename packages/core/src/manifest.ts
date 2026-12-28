/**
 * The daily manifest is the contract between the content pipeline and the
 * host app. One manifest is published per puzzle number at
 * `daily/{n}/manifest.json`. It carries the day's three puzzles, in play
 * order: each names its game bundle and carries the game-specific payload.
 */
import { type LevelManifest, parseLevelManifest } from "./levels";
import { MAX_NOTE_LENGTH, MAX_TAGLINE_LENGTH, PUZZLES_PER_DAY } from "./queue";
import { isPuzzleId } from "./results";

export const MANIFEST_SCHEMA_VERSION = 2;
export const CATALOG_SCHEMA_VERSION = 2;

export interface GameRef {
  /** Stable game id, e.g. "common-thread". Lowercase letters, digits and dashes. */
  id: string;
  /** Immutable bundle version, e.g. "0.1.0". */
  version: string;
}

/** One of a day's puzzles, as listed in the catalog. */
export interface SlotSummary {
  /** 1..PUZZLES_PER_DAY, the order it is played in. */
  slot: number;
  game: GameRef;
  /** Stable id for this puzzle's result and saved board (`makePuzzleId`), unchanged when the queue renumbers days. */
  puzzleId: string;
  title: string;
  /** Optional one-line pitch shown on the landing page and game browser. Plain text. */
  tagline?: string;
  maxTries: number;
  /**
   * Whether `maxTries` represents lives that can run out. Defaults to `true`
   * when omitted; set `false` for round-based games where every round is played
   * so Mewtex uses neutral watch reactions instead of counting down lives.
   */
  lives?: boolean;
}

export interface SlotManifest<P = unknown> extends SlotSummary {
  /** Short rules shown by the host in its help dialog. Plain text. */
  rules: string;
  /** Game-specific payload. Only the game bundle interprets it. */
  puzzle: P;
}

export interface CatalogDay {
  puzzleNumber: number;
  /** Calendar date (YYYY-MM-DD) of the puzzle. Informational. */
  date: string;
  /** Mewtex's one-line dare for the day. Plain text. */
  note?: string;
  puzzles: SlotSummary[];
}

export interface DailyCatalog {
  schemaVersion: typeof CATALOG_SCHEMA_VERSION;
  days: CatalogDay[];
}

export interface DailyManifest<P = unknown> extends Omit<CatalogDay, "puzzles"> {
  schemaVersion: typeof MANIFEST_SCHEMA_VERSION;
  puzzles: SlotManifest<P>[];
  /** The day's free random game, for players without Premium. Only while the day is today (apps/web/edge/lock.ts). */
  freeLevel?: LevelManifest;
}

export class ManifestError extends Error {
  override name = "ManifestError";
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION = /^[0-9A-Za-z.+-]+$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseSlotSummary(json: unknown, expectedSlot: number): SlotSummary {
  if (!isRecord(json)) throw new ManifestError("puzzle must be an object");
  const { slot, game, puzzleId, title, tagline, maxTries, lives } = json;
  if (slot !== expectedSlot) throw new ManifestError(`puzzles must be listed in slot order (expected slot ${expectedSlot})`);
  if (!isRecord(game) || typeof game.id !== "string" || !SLUG.test(game.id)) {
    throw new ManifestError("game.id must be a lowercase slug");
  }
  if (typeof game.version !== "string" || !VERSION.test(game.version)) {
    throw new ManifestError("game.version is invalid");
  }
  if (!isPuzzleId(puzzleId) || puzzleId.split("@")[0] !== game.id) {
    throw new ManifestError("puzzleId must be the game id, optionally followed by @<queued time>");
  }
  if (typeof title !== "string" || title.length === 0) throw new ManifestError("title is required");
  if (tagline !== undefined && (typeof tagline !== "string" || tagline.length > MAX_TAGLINE_LENGTH)) {
    throw new ManifestError(`tagline must be a string of at most ${MAX_TAGLINE_LENGTH} characters`);
  }
  if (!Number.isInteger(maxTries) || (maxTries as number) < 1 || (maxTries as number) > 100) {
    throw new ManifestError("maxTries must be an integer between 1 and 100");
  }
  if (lives !== undefined && typeof lives !== "boolean") {
    throw new ManifestError("lives must be a boolean");
  }
  return {
    slot: expectedSlot,
    game: { id: game.id, version: game.version },
    puzzleId,
    title,
    ...(tagline !== undefined ? { tagline } : {}),
    maxTries: maxTries as number,
    ...(lives !== undefined ? { lives } : {}),
  };
}

function parseDayFields(json: Record<string, unknown>): Omit<CatalogDay, "puzzles"> & { puzzles: unknown[] } {
  const { puzzleNumber, date, note, puzzles } = json;
  if (!Number.isInteger(puzzleNumber) || (puzzleNumber as number) < 1) {
    throw new ManifestError("puzzleNumber must be a positive integer");
  }
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new ManifestError("date must be YYYY-MM-DD");
  }
  if (note !== undefined && (typeof note !== "string" || note.length > MAX_NOTE_LENGTH)) {
    throw new ManifestError(`note must be a string of at most ${MAX_NOTE_LENGTH} characters`);
  }
  if (!Array.isArray(puzzles) || puzzles.length !== PUZZLES_PER_DAY) {
    throw new ManifestError(`a day must have exactly ${PUZZLES_PER_DAY} puzzles`);
  }
  return { puzzleNumber: puzzleNumber as number, date, ...(note !== undefined ? { note } : {}), puzzles };
}

function parseCatalogDay(json: unknown): CatalogDay {
  if (!isRecord(json)) throw new ManifestError("catalog day must be an object");
  const { puzzles, ...day } = parseDayFields(json);
  return { ...day, puzzles: puzzles.map((p, i) => parseSlotSummary(p, i + 1)) };
}

/** Validate one untrusted puzzle of a manifest (listed at `expectedSlot`), or throw ManifestError. */
export function parseSlotManifest(json: unknown, expectedSlot: number): SlotManifest {
  const summary = parseSlotSummary(json, expectedSlot);
  const { rules, puzzle } = json as Record<string, unknown>;
  if (typeof rules !== "string") throw new ManifestError("rules must be a string");
  if (puzzle === undefined) throw new ManifestError("puzzle is required");
  return { ...summary, rules, puzzle };
}

/** Validate untrusted JSON into a DailyManifest, or throw ManifestError. */
export function parseManifest(json: unknown): DailyManifest {
  if (!isRecord(json)) throw new ManifestError("manifest must be an object");
  if (json.schemaVersion !== MANIFEST_SCHEMA_VERSION) {
    throw new ManifestError(`unsupported schemaVersion: ${String(json.schemaVersion)}`);
  }
  const { puzzles, ...day } = parseDayFields(json);
  const freeLevel = parseFreeLevel(json.freeLevel);
  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    ...day,
    puzzles: puzzles.map((raw, i) => parseSlotManifest(raw, i + 1)),
    ...(freeLevel ? { freeLevel } : {}),
  };
}

/** A bad extra must not take the day's puzzles down with it: it reads as none. */
function parseFreeLevel(json: unknown): LevelManifest | null {
  if (json === undefined) return null;
  try {
    return parseLevelManifest(json);
  } catch {
    return null;
  }
}

/** Validate untrusted JSON into a DailyCatalog, or throw ManifestError. */
export function parseCatalog(json: unknown): DailyCatalog {
  if (!isRecord(json)) throw new ManifestError("catalog must be an object");
  const { schemaVersion, days } = json;
  if (schemaVersion !== CATALOG_SCHEMA_VERSION) {
    throw new ManifestError(`unsupported catalog schemaVersion: ${String(schemaVersion)}`);
  }
  if (!Array.isArray(days)) throw new ManifestError("catalog days must be an array");

  const seen = new Set<number>();
  const parsed = days.map(parseCatalogDay);
  for (const day of parsed) {
    if (seen.has(day.puzzleNumber)) throw new ManifestError(`duplicate puzzleNumber in catalog: ${day.puzzleNumber}`);
    seen.add(day.puzzleNumber);
  }
  parsed.sort((a, b) => a.puzzleNumber - b.puzzleNumber);
  return { schemaVersion: CATALOG_SCHEMA_VERSION, days: parsed };
}

/** Path of a puzzle day's manifest, relative to the CDN base. */
export function manifestPath(puzzleNumber: number): string {
  return `daily/${puzzleNumber}/manifest.json`;
}

/** The encrypted copy of a day the site falls back to (docs/premium-lock.md). */
export function backupPath(puzzleNumber: number): string {
  return `backup/${puzzleNumber}.json`;
}

/** Path of the published days catalog, relative to the CDN base. */
export function catalogPath(): string {
  return "daily/catalog.json";
}

/** Path of a game bundle's entry document, relative to the CDN base. */
export function gameEntryPath(game: GameRef): string {
  return `games/${game.id}/${game.version}/index.html`;
}
