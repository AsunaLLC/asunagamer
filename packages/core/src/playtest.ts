/**
 * Playtest levels: fresh, unseen puzzles for the local speedrun (`/speedrun/`,
 * `pnpm speedrun`), kept apart from the daily queue.
 *
 * Each game may have one `content/playtest/<game-id>.json`:
 *
 *   { "game": "<game-id>", "levels": [ { "name": "<short name>", "puzzle": { ... } }, ... ] }
 *
 * with two or more levels, each carrying the same payload its daily puzzle
 * would. `pnpm assemble` checks each payload with the game's own
 * `parsePuzzle`, and publishes one manifest per level plus a catalog under
 * `playtest/` in the CDN tree. A game without a file falls back to its queued
 * daily puzzles, marked "daily" (already seen).
 *
 * Levels get synthetic puzzle numbers from PLAYTEST_FIRST_NUMBER up, so they
 * never collide with a real day.
 */
import { type ContentKeys, type KeyedPuzzle, repeatKeys } from "./content";
import { type GameRef, ManifestError, parseSlotManifest, type SlotManifest } from "./manifest";
import { MAX_TAGLINE_LENGTH } from "./queue";

export const PLAYTEST_SCHEMA_VERSION = 1;
/** Playtest levels are numbered from here up: far past any real day (about 24 years of them). */
export const PLAYTEST_FIRST_NUMBER = 9001;
export const MIN_PLAYTEST_LEVELS = 2;
export const MAX_PLAYTEST_LEVELS = 20;
export const MAX_LEVEL_NAME_LENGTH = 60;

/** Where a level came from: a fresh playtest level, or a queued daily puzzle the player may have seen. */
export type LevelSource = "fresh" | "daily";
export const LEVEL_SOURCES: readonly LevelSource[] = ["fresh", "daily"];

export class PlaytestError extends Error {
  override name = "PlaytestError";
}

export interface PlaytestFileLevel {
  name: string;
  /** Game-specific payload, the same shape as the game's daily puzzle. */
  puzzle: unknown;
}

/** One `content/playtest/<game-id>.json`. */
export interface PlaytestFile {
  game: string;
  levels: PlaytestFileLevel[];
}

export interface PlaytestLevel {
  /**
   * Stable id for this level's board and result in a speedrun:
   * `<game-id>.<hash>`. A new payload or game version makes a new level.
   */
  id: string;
  name: string;
  source: LevelSource;
  /** Synthetic puzzle number handed to the game (PLAYTEST_FIRST_NUMBER and up). */
  puzzleNumber: number;
}

export interface PlaytestGame {
  game: GameRef;
  title: string;
  tagline?: string;
  maxTries: number;
  lives?: boolean;
  /** Level 1 is the default; the rest are for the level switcher. */
  levels: PlaytestLevel[];
}

/** `playtest/catalog.json`: every game of the speedrun, in queue order. */
export interface PlaytestCatalog {
  schemaVersion: typeof PLAYTEST_SCHEMA_VERSION;
  games: PlaytestGame[];
}

/** `playtest/{n}/manifest.json`: one level, as a puzzle the host can hand to its game. */
export interface PlaytestManifest {
  schemaVersion: typeof PLAYTEST_SCHEMA_VERSION;
  level: PlaytestLevel;
  /** Checked exactly like a daily manifest's puzzle (`parseSlotManifest`). */
  puzzle: SlotManifest;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LEVEL_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*\.[0-9a-f]{8}$/;
const FILE_KEYS = new Set(["game", "levels"]);
const LEVEL_KEYS = new Set(["name", "puzzle"]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function extraKeys(json: Record<string, unknown>, allowed: Set<string>): string[] {
  return Object.keys(json).filter((key) => !allowed.has(key));
}

export function playtestCatalogPath(): string {
  return "playtest/catalog.json";
}

export function playtestManifestPath(puzzleNumber: number): string {
  return `playtest/${puzzleNumber}/manifest.json`;
}

/** Validate one playtest file's shape. `fileName` is its name in content/playtest/. Payloads are the game's to check. */
export function parsePlaytestFile(json: unknown, fileName: string): PlaytestFile {
  if (!isRecord(json)) throw new PlaytestError("playtest file must be an object");
  const extra = extraKeys(json, FILE_KEYS);
  if (extra.length) throw new PlaytestError(`unexpected field(s): ${extra.join(", ")}`);
  const { game, levels } = json;
  if (typeof game !== "string" || !SLUG.test(game)) throw new PlaytestError('"game" must be a game id');
  if (fileName !== `${game}.json`) throw new PlaytestError(`file must be named ${game}.json (its "game")`);
  if (!Array.isArray(levels) || levels.length < MIN_PLAYTEST_LEVELS || levels.length > MAX_PLAYTEST_LEVELS) {
    throw new PlaytestError(`"levels" must list ${MIN_PLAYTEST_LEVELS} to ${MAX_PLAYTEST_LEVELS} levels`);
  }
  const names = new Set<string>();
  return {
    game,
    levels: levels.map((raw, i) => {
      const where = `level ${i + 1}`;
      if (!isRecord(raw)) throw new PlaytestError(`${where} must be an object`);
      const extraLevel = extraKeys(raw, LEVEL_KEYS);
      if (extraLevel.length) throw new PlaytestError(`${where}: unexpected field(s): ${extraLevel.join(", ")}`);
      const { name, puzzle } = raw;
      if (typeof name !== "string" || !name.trim() || name.length > MAX_LEVEL_NAME_LENGTH || name !== name.trim()) {
        throw new PlaytestError(`${where}: "name" must be trimmed text of 1 to ${MAX_LEVEL_NAME_LENGTH} characters`);
      }
      const key = name.toLowerCase();
      if (names.has(key)) throw new PlaytestError(`${where}: another level is already named "${name}"`);
      names.add(key);
      if (puzzle === undefined) throw new PlaytestError(`${where}: missing "puzzle"`);
      return { name, puzzle };
    }),
  };
}

/** FNV-1a, 32 bits, as 8 hex digits. Not cryptographic: it only tells levels apart. */
function hash8(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** The level id of a payload for one game version (see `PlaytestLevel.id`). */
export function playtestLevelId(game: GameRef, puzzle: unknown): string {
  return `${game.id}.${hash8(`${game.version}\n${JSON.stringify(puzzle)}`)}`;
}

function parseLevel(json: unknown): PlaytestLevel {
  if (!isRecord(json)) throw new ManifestError("level must be an object");
  const { id, name, source, puzzleNumber } = json;
  if (typeof id !== "string" || !LEVEL_ID.test(id)) throw new ManifestError("level id is invalid");
  if (typeof name !== "string" || !name.trim() || name.length > MAX_LEVEL_NAME_LENGTH) {
    throw new ManifestError("level name is invalid");
  }
  if (!LEVEL_SOURCES.includes(source as LevelSource)) throw new ManifestError("level source is invalid");
  if (!Number.isSafeInteger(puzzleNumber) || (puzzleNumber as number) < PLAYTEST_FIRST_NUMBER) {
    throw new ManifestError(`level puzzleNumber must be an integer from ${PLAYTEST_FIRST_NUMBER}`);
  }
  return { id, name, source: source as LevelSource, puzzleNumber: puzzleNumber as number };
}

function parseGame(json: unknown): PlaytestGame {
  if (!isRecord(json)) throw new ManifestError("playtest game must be an object");
  const { game, title, tagline, maxTries, lives, levels } = json;
  if (!isRecord(game) || typeof game.id !== "string" || !SLUG.test(game.id)) {
    throw new ManifestError("game.id must be a lowercase slug");
  }
  if (typeof game.version !== "string" || !/^[0-9A-Za-z.+-]+$/.test(game.version)) {
    throw new ManifestError("game.version is invalid");
  }
  if (typeof title !== "string" || !title) throw new ManifestError("title is required");
  if (tagline !== undefined && (typeof tagline !== "string" || tagline.length > MAX_TAGLINE_LENGTH)) {
    throw new ManifestError(`tagline must be a string of at most ${MAX_TAGLINE_LENGTH} characters`);
  }
  if (!Number.isInteger(maxTries) || (maxTries as number) < 1 || (maxTries as number) > 100) {
    throw new ManifestError("maxTries must be an integer between 1 and 100");
  }
  if (lives !== undefined && typeof lives !== "boolean") {
    throw new ManifestError("lives must be a boolean");
  }
  if (!Array.isArray(levels) || levels.length === 0) throw new ManifestError("a playtest game needs at least one level");
  const parsed = levels.map(parseLevel);
  const gameId = game.id;
  if (parsed.some((l) => l.id.split(".")[0] !== gameId)) throw new ManifestError("level ids must start with their game id");
  return {
    game: { id: game.id, version: game.version },
    title,
    ...(tagline !== undefined ? { tagline } : {}),
    maxTries: maxTries as number,
    ...(lives !== undefined ? { lives } : {}),
    levels: parsed,
  };
}

/** Validate untrusted JSON into a PlaytestCatalog, or throw ManifestError. */
export function parsePlaytestCatalog(json: unknown): PlaytestCatalog {
  if (!isRecord(json)) throw new ManifestError("playtest catalog must be an object");
  if (json.schemaVersion !== PLAYTEST_SCHEMA_VERSION) {
    throw new ManifestError(`unsupported playtest schemaVersion: ${String(json.schemaVersion)}`);
  }
  if (!Array.isArray(json.games)) throw new ManifestError("playtest games must be an array");
  const games = json.games.map(parseGame);
  const ids = new Set<string>();
  const numbers = new Set<number>();
  for (const g of games) {
    if (ids.has(g.game.id)) throw new ManifestError(`duplicate game in playtest catalog: ${g.game.id}`);
    ids.add(g.game.id);
    for (const l of g.levels) {
      if (numbers.has(l.puzzleNumber)) throw new ManifestError(`duplicate playtest puzzleNumber: ${l.puzzleNumber}`);
      numbers.add(l.puzzleNumber);
    }
  }
  return { schemaVersion: PLAYTEST_SCHEMA_VERSION, games };
}

/** Validate untrusted JSON into a PlaytestManifest, or throw ManifestError. */
export function parsePlaytestManifest(json: unknown): PlaytestManifest {
  if (!isRecord(json)) throw new ManifestError("playtest manifest must be an object");
  if (json.schemaVersion !== PLAYTEST_SCHEMA_VERSION) {
    throw new ManifestError(`unsupported playtest schemaVersion: ${String(json.schemaVersion)}`);
  }
  const level = parseLevel(json.level);
  const puzzle = parseSlotManifest(json.puzzle, 1);
  if (level.id.split(".")[0] !== puzzle.game.id) throw new ManifestError("level and puzzle are for different games");
  return { schemaVersion: PLAYTEST_SCHEMA_VERSION, level, puzzle };
}

export interface PlaytestGameInput {
  game: GameRef;
  title: string;
  tagline?: string;
  maxTries: number;
  lives?: boolean;
  rules: string;
  /** Levels from content/playtest/<id>.json, payloads already checked by the game. Empty when it has none. */
  fresh: readonly PlaytestFileLevel[];
  /** The game's queued daily puzzles in queue order: its levels when it has no fresh ones. */
  daily: readonly { puzzleNumber: number; puzzleId: string; tagline?: string; puzzle: unknown }[];
}

/**
 * The playtest catalog and one manifest per level, for games given in run
 * order. Games with neither fresh levels nor a daily puzzle are left out.
 * Everything is checked with the same parsers the host uses.
 */
export function buildPlaytest(games: readonly PlaytestGameInput[]): { catalog: PlaytestCatalog; manifests: PlaytestManifest[] } {
  let next = PLAYTEST_FIRST_NUMBER;
  const manifests: PlaytestManifest[] = [];
  const catalogGames: PlaytestGame[] = [];
  for (const g of games) {
    const sources = g.fresh.length
      ? g.fresh.map((l) => ({ name: l.name, source: "fresh" as const, puzzleId: g.game.id, tagline: g.tagline, puzzle: l.puzzle }))
      : g.daily.map((d) => ({
          name: `Daily #${d.puzzleNumber}`,
          source: "daily" as const,
          puzzleId: d.puzzleId,
          tagline: d.tagline ?? g.tagline,
          puzzle: d.puzzle,
        }));
    if (!sources.length) continue;
    const levels: PlaytestLevel[] = [];
    for (const s of sources) {
      const level: PlaytestLevel = { id: playtestLevelId(g.game, s.puzzle), name: s.name, source: s.source, puzzleNumber: next++ };
      const manifest = parsePlaytestManifest({
        schemaVersion: PLAYTEST_SCHEMA_VERSION,
        level,
        puzzle: {
          slot: 1,
          game: g.game,
          puzzleId: s.puzzleId,
          title: g.title,
          ...(s.tagline ? { tagline: s.tagline } : {}),
          maxTries: g.maxTries,
          ...(g.lives === false ? { lives: false } : {}),
          rules: g.rules,
          puzzle: s.puzzle,
        },
      });
      manifests.push(manifest);
      levels.push(level);
    }
    catalogGames.push({
      game: g.game,
      title: g.title,
      ...(g.tagline ? { tagline: g.tagline } : {}),
      maxTries: g.maxTries,
      ...(g.lives === false ? { lives: false } : {}),
      levels,
    });
  }
  const catalog = parsePlaytestCatalog({ schemaVersion: PLAYTEST_SCHEMA_VERSION, games: catalogGames });
  return { catalog, manifests };
}

export interface KeyedLevel {
  game: string;
  /** How to name the level in a warning, e.g. `content/playtest/catwalk.json level 2 ("Zigzag")`. */
  where: string;
  keys: ContentKeys;
}

/**
 * Playtest levels that aren't fresh: they reuse an answer or the content of a
 * queued daily puzzle, or of an earlier level. Warnings, not errors.
 */
export function playtestRepeats(queued: readonly KeyedPuzzle[], levels: readonly KeyedLevel[]): string[] {
  const warnings: string[] = [];
  const answers = new Map<string, string>();
  const contents = new Map<string, string>();
  for (const p of queued) {
    const keys = repeatKeys(p.game, p.keys);
    const where = `queued day #${p.puzzleNumber}`;
    if (!answers.has(keys.answer)) answers.set(keys.answer, where);
    if (!contents.has(keys.content)) contents.set(keys.content, where);
  }
  for (const level of levels) {
    const keys = repeatKeys(level.game, level.keys);
    const earlierAnswer = answers.get(keys.answer);
    const earlierContent = contents.get(keys.content);
    if (earlierAnswer) warnings.push(`${level.where} reuses the answer "${level.keys.answer}" from ${earlierAnswer}`);
    else answers.set(keys.answer, level.where);
    if (earlierContent && earlierContent !== earlierAnswer) warnings.push(`${level.where} reuses the content of ${earlierContent}`);
    if (!earlierContent) contents.set(keys.content, level.where);
  }
  return warnings;
}
