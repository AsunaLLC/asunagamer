/**
 * Levels: every game's library of puzzles outside the daily queue. The random
 * spin plays them (`/spin/?game=<id>&level=<level>`).
 *
 * Each game has one `content/levels/<game-id>.json`:
 *
 *   { "game": "<game-id>", "levels": [ { "id": "l1", "name": "<short name>", "puzzle": { ... } }, ... ] }
 *
 * with at least MIN_LEVELS levels, each carrying the same payload a daily
 * puzzle of that game would. A level's full id is `<game-id>/<id>` (see
 * `levelKey`); ids are stable, so a changed puzzle gets a new id and an id is
 * never reused. `pnpm assemble` checks each payload with the game's own
 * `parsePuzzle`, rejects a level that repeats an answer or the content of a
 * daily puzzle or another level of its game, and publishes a catalog plus one
 * manifest per level under `levels/` in the CDN tree.
 */
import { type ContentKeys, type KeyedPuzzle, repeatKeys } from "./content";
import { type GameRef, ManifestError, parseSlotManifest, type SlotManifest } from "./manifest";
import { MAX_TAGLINE_LENGTH } from "./queue";

export const LEVELS_SCHEMA_VERSION = 1;
/** Every live game ships at least this many levels. */
export const MIN_LEVELS = 3;
export const MAX_LEVELS = 100;
export const MAX_LEVEL_NAME_LENGTH = 60;
export const MAX_LEVEL_ID_LENGTH = 32;

export class LevelError extends Error {
  override name = "LevelError";
}

export interface LevelFileEntry {
  /** Stable within the game, e.g. "l1". Lowercase letters, digits and dashes. */
  id: string;
  name: string;
  /** Game-specific payload, the same shape as the game's daily puzzle. */
  puzzle: unknown;
}

/** One `content/levels/<game-id>.json`. */
export interface LevelFile {
  game: string;
  levels: LevelFileEntry[];
}

/** A level as listed in the catalog. */
export interface LevelSummary {
  id: string;
  name: string;
}

export interface LevelGame {
  game: GameRef;
  title: string;
  tagline?: string;
  maxTries: number;
  lives?: boolean;
  levels: LevelSummary[];
}

/** `levels/catalog.json`: every game with levels, sorted by game id. */
export interface LevelCatalog {
  schemaVersion: typeof LEVELS_SCHEMA_VERSION;
  games: LevelGame[];
}

/** `levels/<game-id>/<level-id>.json`: one level, as a puzzle the host can hand to its game. */
export interface LevelManifest {
  schemaVersion: typeof LEVELS_SCHEMA_VERSION;
  level: LevelSummary;
  /** Checked exactly like a daily manifest's puzzle (`parseSlotManifest`); always slot 1. */
  puzzle: SlotManifest;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION = /^[0-9A-Za-z.+-]+$/;
const FILE_KEYS = new Set(["game", "levels"]);
const LEVEL_KEYS = new Set(["id", "name", "puzzle"]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function extraKeys(json: Record<string, unknown>, allowed: Set<string>): string[] {
  return Object.keys(json).filter((key) => !allowed.has(key));
}

export function isLevelId(id: unknown): id is string {
  return typeof id === "string" && id.length <= MAX_LEVEL_ID_LENGTH && SLUG.test(id);
}

export function isGameId(id: unknown): id is string {
  return typeof id === "string" && id.length <= 64 && SLUG.test(id);
}

/** A level's id across every game: `<game-id>/<level-id>`, e.g. `fat-cat/l2`. */
export function levelKey(game: string, level: string): string {
  return `${game}/${level}`;
}

function isLevelName(name: unknown): name is string {
  return typeof name === "string" && !!name.trim() && name.length <= MAX_LEVEL_NAME_LENGTH && name === name.trim();
}

export function levelCatalogPath(): string {
  return "levels/catalog.json";
}

export function levelManifestPath(game: string, level: string): string {
  return `levels/${game}/${level}.json`;
}

/** Validate one level file's shape. `fileName` is its name in content/levels/. Payloads are the game's to check. */
export function parseLevelFile(json: unknown, fileName: string): LevelFile {
  if (!isRecord(json)) throw new LevelError("level file must be an object");
  const extra = extraKeys(json, FILE_KEYS);
  if (extra.length) throw new LevelError(`unexpected field(s): ${extra.join(", ")}`);
  const { game, levels } = json;
  if (!isGameId(game)) throw new LevelError('"game" must be a game id');
  if (fileName !== `${game}.json`) throw new LevelError(`file must be named ${game}.json (its "game")`);
  if (!Array.isArray(levels) || levels.length < MIN_LEVELS || levels.length > MAX_LEVELS) {
    throw new LevelError(`"levels" must list ${MIN_LEVELS} to ${MAX_LEVELS} levels`);
  }
  const ids = new Set<string>();
  const names = new Set<string>();
  return {
    game,
    levels: levels.map((raw, i) => {
      const where = `level ${i + 1}`;
      if (!isRecord(raw)) throw new LevelError(`${where} must be an object`);
      const extraLevel = extraKeys(raw, LEVEL_KEYS);
      if (extraLevel.length) throw new LevelError(`${where}: unexpected field(s): ${extraLevel.join(", ")}`);
      const { id, name, puzzle } = raw;
      if (!isLevelId(id)) throw new LevelError(`${where}: "id" must be a short lowercase slug, e.g. "l${i + 1}"`);
      if (ids.has(id)) throw new LevelError(`${where}: another level already has the id "${id}"`);
      ids.add(id);
      if (!isLevelName(name)) {
        throw new LevelError(`${where}: "name" must be trimmed text of 1 to ${MAX_LEVEL_NAME_LENGTH} characters`);
      }
      const key = name.toLowerCase();
      if (names.has(key)) throw new LevelError(`${where}: another level is already named "${name}"`);
      names.add(key);
      if (puzzle === undefined) throw new LevelError(`${where}: missing "puzzle"`);
      return { id, name, puzzle };
    }),
  };
}

function parseLevelSummary(json: unknown): LevelSummary {
  if (!isRecord(json)) throw new ManifestError("level must be an object");
  const { id, name } = json;
  if (!isLevelId(id)) throw new ManifestError("level id is invalid");
  if (!isLevelName(name)) throw new ManifestError("level name is invalid");
  return { id, name };
}

function parseLevelGame(json: unknown): LevelGame {
  if (!isRecord(json)) throw new ManifestError("level game must be an object");
  const { game, title, tagline, maxTries, lives, levels } = json;
  if (!isRecord(game) || !isGameId(game.id)) throw new ManifestError("game.id must be a lowercase slug");
  if (typeof game.version !== "string" || !VERSION.test(game.version)) throw new ManifestError("game.version is invalid");
  if (typeof title !== "string" || !title) throw new ManifestError("title is required");
  if (tagline !== undefined && (typeof tagline !== "string" || tagline.length > MAX_TAGLINE_LENGTH)) {
    throw new ManifestError(`tagline must be a string of at most ${MAX_TAGLINE_LENGTH} characters`);
  }
  if (!Number.isInteger(maxTries) || (maxTries as number) < 1 || (maxTries as number) > 100) {
    throw new ManifestError("maxTries must be an integer between 1 and 100");
  }
  if (lives !== undefined && typeof lives !== "boolean") throw new ManifestError("lives must be a boolean");
  if (!Array.isArray(levels) || levels.length === 0) throw new ManifestError("a game in the level catalog needs at least one level");
  const parsed = levels.map(parseLevelSummary);
  if (new Set(parsed.map((l) => l.id)).size !== parsed.length) throw new ManifestError(`duplicate level id in ${game.id}`);
  return {
    game: { id: game.id, version: game.version },
    title,
    ...(tagline !== undefined ? { tagline } : {}),
    maxTries: maxTries as number,
    ...(lives !== undefined ? { lives } : {}),
    levels: parsed,
  };
}

/** Validate untrusted JSON into a LevelCatalog, or throw ManifestError. */
export function parseLevelCatalog(json: unknown): LevelCatalog {
  if (!isRecord(json)) throw new ManifestError("level catalog must be an object");
  if (json.schemaVersion !== LEVELS_SCHEMA_VERSION) {
    throw new ManifestError(`unsupported level catalog schemaVersion: ${String(json.schemaVersion)}`);
  }
  if (!Array.isArray(json.games)) throw new ManifestError("level catalog games must be an array");
  const games = json.games.map(parseLevelGame);
  const ids = new Set<string>();
  for (const g of games) {
    if (ids.has(g.game.id)) throw new ManifestError(`duplicate game in level catalog: ${g.game.id}`);
    ids.add(g.game.id);
  }
  return { schemaVersion: LEVELS_SCHEMA_VERSION, games };
}

/** Validate untrusted JSON into a LevelManifest, or throw ManifestError. */
export function parseLevelManifest(json: unknown): LevelManifest {
  if (!isRecord(json)) throw new ManifestError("level manifest must be an object");
  if (json.schemaVersion !== LEVELS_SCHEMA_VERSION) {
    throw new ManifestError(`unsupported level schemaVersion: ${String(json.schemaVersion)}`);
  }
  const level = parseLevelSummary(json.level);
  const puzzle = parseSlotManifest(json.puzzle, 1);
  return { schemaVersion: LEVELS_SCHEMA_VERSION, level, puzzle };
}

export interface LevelGameInput {
  game: GameRef;
  title: string;
  tagline?: string;
  maxTries: number;
  lives?: boolean;
  rules: string;
  /** Levels from content/levels/<id>.json, payloads already checked by the game. */
  levels: readonly LevelFileEntry[];
}

/**
 * The level catalog and one manifest per level. Games without levels are left
 * out. Everything is checked with the same parsers the host uses.
 */
export function buildLevels(games: readonly LevelGameInput[]): { catalog: LevelCatalog; manifests: LevelManifest[] } {
  const manifests: LevelManifest[] = [];
  const catalogGames: LevelGame[] = [];
  for (const g of [...games].sort((a, b) => a.game.id.localeCompare(b.game.id))) {
    if (!g.levels.length) continue;
    const head = {
      title: g.title,
      ...(g.tagline ? { tagline: g.tagline } : {}),
      maxTries: g.maxTries,
      ...(g.lives === false ? { lives: false } : {}),
    };
    for (const l of g.levels) {
      manifests.push(
        parseLevelManifest({
          schemaVersion: LEVELS_SCHEMA_VERSION,
          level: { id: l.id, name: l.name },
          puzzle: { slot: 1, game: g.game, puzzleId: g.game.id, ...head, rules: g.rules, puzzle: l.puzzle },
        }),
      );
    }
    catalogGames.push({ game: g.game, ...head, levels: g.levels.map((l) => ({ id: l.id, name: l.name })) });
  }
  const catalog = parseLevelCatalog({ schemaVersion: LEVELS_SCHEMA_VERSION, games: catalogGames });
  return { catalog, manifests };
}

export interface KeyedLevel {
  game: string;
  /** How to name the level in a problem, e.g. `content/levels/catwalk.json level l2`. */
  where: string;
  keys: ContentKeys;
}

/**
 * Levels that aren't fresh: they share an answer or the content with a queued
 * daily puzzle of their game, or with another of its levels. Problems (empty
 * when every level is new). Daily-against-daily repeats are `findRepeats`'.
 */
export function findLevelRepeats(queued: readonly KeyedPuzzle[], levels: readonly KeyedLevel[]): string[] {
  const problems: string[] = [];
  const answers = new Map<string, string>();
  const contents = new Map<string, string>();
  for (const p of queued) {
    const keys = repeatKeys(p.game, p.keys);
    const where = `${p.label ?? `day #${p.puzzleNumber}`} puzzle ${p.slot}`;
    if (!answers.has(keys.answer)) answers.set(keys.answer, where);
    if (!contents.has(keys.content)) contents.set(keys.content, where);
  }
  for (const level of levels) {
    const keys = repeatKeys(level.game, level.keys);
    const earlierAnswer = answers.get(keys.answer);
    const earlierContent = contents.get(keys.content);
    if (earlierAnswer) problems.push(`${level.where} and ${earlierAnswer} share the answer "${level.keys.answer}"`);
    else answers.set(keys.answer, level.where);
    if (earlierContent) {
      if (earlierContent !== earlierAnswer) problems.push(`${level.where} and ${earlierContent} share the same content`);
    } else {
      contents.set(keys.content, level.where);
    }
  }
  return problems;
}
