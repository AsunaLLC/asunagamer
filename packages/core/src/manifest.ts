/**
 * The daily manifest is the contract between the content pipeline and the
 * host app. One manifest is published per puzzle number at
 * `daily/{n}/manifest.json`; it names the game bundle to load and carries the
 * game-specific puzzle payload.
 */
export const MANIFEST_SCHEMA_VERSION = 1;
export const CATALOG_SCHEMA_VERSION = 1;

export interface GameRef {
  /** Stable game id, e.g. "common-thread". Lowercase letters, digits and dashes. */
  id: string;
  /** Immutable bundle version, e.g. "0.1.0". */
  version: string;
}

export interface CatalogEntry {
  puzzleNumber: number;
  /** Calendar date (YYYY-MM-DD) of the puzzle. Informational. */
  date: string;
  game: GameRef;
  title: string;
  /** Optional one-line pitch shown on the landing page and game browser. Plain text. */
  tagline?: string;
  maxTries: number;
}

export interface DailyCatalog {
  schemaVersion: typeof CATALOG_SCHEMA_VERSION;
  entries: CatalogEntry[];
}

export interface DailyManifest<P = unknown> extends CatalogEntry {
  schemaVersion: typeof MANIFEST_SCHEMA_VERSION;
  /** Short rules shown by the host in its help dialog. Plain text. */
  rules: string;
  /** Game-specific payload. Only the game bundle interprets it. */
  puzzle: P;
}

export class ManifestError extends Error {
  override name = "ManifestError";
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION = /^[0-9A-Za-z.+-]+$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseEntry(json: unknown): CatalogEntry {
  if (!isRecord(json)) throw new ManifestError("manifest must be an object");
  const { puzzleNumber, date, game, title, tagline, maxTries } = json;

  if (!Number.isInteger(puzzleNumber) || (puzzleNumber as number) < 1) {
    throw new ManifestError("puzzleNumber must be a positive integer");
  }
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new ManifestError("date must be YYYY-MM-DD");
  }
  if (!isRecord(game) || typeof game.id !== "string" || !SLUG.test(game.id)) {
    throw new ManifestError("game.id must be a lowercase slug");
  }
  if (typeof game.version !== "string" || !VERSION.test(game.version)) {
    throw new ManifestError("game.version is invalid");
  }
  if (typeof title !== "string" || title.length === 0) throw new ManifestError("title is required");
  if (tagline !== undefined && (typeof tagline !== "string" || tagline.length > 140)) {
    throw new ManifestError("tagline must be a string of at most 140 characters");
  }
  if (!Number.isInteger(maxTries) || (maxTries as number) < 1 || (maxTries as number) > 100) {
    throw new ManifestError("maxTries must be an integer between 1 and 100");
  }

  return {
    puzzleNumber: puzzleNumber as number,
    date,
    game: { id: game.id, version: game.version },
    title,
    ...(tagline !== undefined ? { tagline } : {}),
    maxTries: maxTries as number,
  };
}

/** Validate untrusted JSON into a DailyManifest, or throw ManifestError. */
export function parseManifest(json: unknown): DailyManifest {
  if (!isRecord(json)) throw new ManifestError("manifest must be an object");
  const { schemaVersion, rules, puzzle } = json;

  if (schemaVersion !== MANIFEST_SCHEMA_VERSION) {
    throw new ManifestError(`unsupported schemaVersion: ${String(schemaVersion)}`);
  }
  const entry = parseEntry(json);
  if (typeof rules !== "string") throw new ManifestError("rules must be a string");
  if (puzzle === undefined) throw new ManifestError("puzzle is required");

  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    ...entry,
    rules,
    puzzle,
  };
}

/** Validate untrusted JSON into a DailyCatalog, or throw ManifestError. */
export function parseCatalog(json: unknown): DailyCatalog {
  if (!isRecord(json)) throw new ManifestError("catalog must be an object");
  const { schemaVersion, entries } = json;

  if (schemaVersion !== CATALOG_SCHEMA_VERSION) {
    throw new ManifestError(`unsupported catalog schemaVersion: ${String(schemaVersion)}`);
  }
  if (!Array.isArray(entries)) throw new ManifestError("catalog entries must be an array");

  const seenNumbers = new Set<number>();
  const seenGames = new Set<string>();
  const parsed: CatalogEntry[] = [];

  for (const raw of entries) {
    const entry = parseEntry(raw);
    if (seenNumbers.has(entry.puzzleNumber)) {
      throw new ManifestError(`duplicate puzzleNumber in catalog: ${entry.puzzleNumber}`);
    }
    if (seenGames.has(entry.game.id)) {
      throw new ManifestError(`duplicate game.id in catalog: ${entry.game.id}`);
    }
    seenNumbers.add(entry.puzzleNumber);
    seenGames.add(entry.game.id);
    parsed.push(entry);
  }

  parsed.sort((a, b) => a.puzzleNumber - b.puzzleNumber);
  return { schemaVersion: CATALOG_SCHEMA_VERSION, entries: parsed };
}

/** Path of a puzzle's manifest, relative to the CDN base. */
export function manifestPath(puzzleNumber: number): string {
  return `daily/${puzzleNumber}/manifest.json`;
}

/** Path of the published games catalog, relative to the CDN base. */
export function catalogPath(): string {
  return "daily/catalog.json";
}

/** Path of a game bundle's entry document, relative to the CDN base. */
export function gameEntryPath(game: GameRef): string {
  return `games/${game.id}/${game.version}/index.html`;
}
