/**
 * Shared by `pnpm assemble` and `pnpm mewtex`: read the games, the day queue
 * and the level library, validate every payload with its game's own
 * `src/content.ts`, and check that no game repeats an answer or its content.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  type ContentKeys,
  findLevelRepeats,
  findRepeats,
  type FreePicks,
  type FreePlan,
  type KeyedLevel,
  type KeyedPuzzle,
  type LevelFile,
  parseFreePicks,
  parseLevelFile,
  parseQueuedDay,
  planFreeLevels,
  puzzleNumberAt,
  type ScheduledDay,
  scheduleDays,
} from "../packages/core/src/index";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const contentDir = join(root, "content/daily");
export const levelsDir = join(root, "content/levels");
/**
 * Days taken out of the queue after players could see them: never scheduled,
 * but their answers and content count as used, so no later puzzle repeats them.
 */
export const freeFile = join(root, "content/free.json");
export const retiredDir = join(root, "content/retired");
/**
 * Single puzzles replaced inside a queued day, or old levels, kept so their
 * answers and content count as used (`{ "puzzles": [{ "game", "note", "puzzle" }] }`).
 */
export const retiredPuzzlesFile = join(root, "content/retired-puzzles.json");

interface RetiredPuzzle {
  game: string;
  note: string;
  puzzle: unknown;
}

function parseRetiredPuzzles(json: unknown): RetiredPuzzle[] {
  if (typeof json !== "object" || json === null || !Array.isArray((json as { puzzles?: unknown }).puzzles)) {
    throw new Error('expected { "puzzles": [...] }');
  }
  return (json as { puzzles: unknown[] }).puzzles.map((p, i) => {
    const { game, note, puzzle } = (p ?? {}) as Record<string, unknown>;
    if (typeof game !== "string" || typeof note !== "string" || !note.trim() || puzzle === undefined) {
      throw new Error(`puzzle ${i + 1}: needs "game", a non-empty "note" and "puzzle"`);
    }
    return { game, note, puzzle };
  });
}

export interface GameMeta {
  dir: string;
  id: string;
  version: string;
  title: string;
  tagline?: string;
  rules: string;
  maxTries: number;
  lives?: boolean;
}

/** What every game exports from `games/<id>/src/content.ts`. */
export interface ContentModule {
  parsePuzzle(raw: unknown): unknown;
  contentKeys(puzzle: never): ContentKeys;
  /** Optional slow quality gate (simulations). Problems, or [] when fine. */
  qualityProblems?(puzzle: never): string[];
}

export function readGames(): Map<string, GameMeta> {
  const games = new Map<string, GameMeta>();
  for (const name of readdirSync(join(root, "games"))) {
    const dir = join(root, "games", name);
    const pkgPath = join(dir, "package.json");
    if (!existsSync(pkgPath)) continue;
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    const meta = pkg.purrhaps;
    if (!meta) continue;
    if (meta.lives !== undefined && typeof meta.lives !== "boolean") {
      throw new Error(`${pkgPath}: purrhaps.lives must be a boolean`);
    }
    games.set(meta.id, {
      dir,
      id: meta.id,
      version: pkg.version,
      title: meta.title,
      tagline: meta.tagline,
      rules: meta.rules,
      maxTries: meta.maxTries,
      ...(meta.lives !== undefined ? { lives: meta.lives } : {}),
    });
  }
  return games;
}

export async function loadContentModule(game: GameMeta): Promise<ContentModule> {
  const file = join(game.dir, "src/content.ts");
  if (!existsSync(file)) throw new Error(`${game.id}: missing src/content.ts (parsePuzzle + contentKeys)`);
  const mod = (await import(pathToFileURL(file).href)) as Partial<ContentModule>;
  if (typeof mod.parsePuzzle !== "function" || typeof mod.contentKeys !== "function") {
    throw new Error(`${game.id}: src/content.ts must export parsePuzzle and contentKeys`);
  }
  return mod as ContentModule;
}

export interface CheckedSchedule {
  schedule: ScheduledDay[];
  /** Keys of every scheduled puzzle, then every retired one (puzzleNumber 0, with a label). */
  keyed: KeyedPuzzle[];
  /** Day file of each puzzle number. */
  files: Map<number, string>;
}

/** Read, validate and number the queue. Throws with every problem found. */
export async function readCheckedSchedule(games: Map<string, GameMeta>): Promise<CheckedSchedule> {
  const problems: string[] = [];
  const days = [];
  const fileOf = new Map<string, string>();
  for (const file of readdirSync(contentDir).sort()) {
    const where = `content/daily/${file}`;
    try {
      if (!file.endsWith(".json")) throw new Error("expected <queued>.json");
      const day = parseQueuedDay(JSON.parse(readFileSync(join(contentDir, file), "utf8")), file);
      days.push(day);
      fileOf.set(day.queued, where);
    } catch (err) {
      problems.push(`${where}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (problems.length) throw new Error(problems.join("\n"));

  const schedule = scheduleDays(days);
  const modules = new Map<string, ContentModule>();
  const keyed: KeyedPuzzle[] = [];
  const files = new Map<number, string>();
  for (const day of schedule) {
    const where = fileOf.get(day.queued)!;
    files.set(day.puzzleNumber, where);
    for (const [i, slot] of day.puzzles.entries()) {
      const at = `${where} puzzle ${i + 1} (${slot.game})`;
      const game = games.get(slot.game);
      if (!game) {
        problems.push(`${at}: unknown game (no games/*/package.json with that purrhaps.id)`);
        continue;
      }
      try {
        let mod = modules.get(game.id);
        if (!mod) {
          mod = await loadContentModule(game);
          modules.set(game.id, mod);
        }
        const puzzle = mod.parsePuzzle(slot.puzzle) as never;
        keyed.push({ puzzleNumber: day.puzzleNumber, slot: i + 1, game: game.id, keys: mod.contentKeys(puzzle) });
      } catch (err) {
        problems.push(`${at}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
  for (const file of existsSync(retiredDir) ? readdirSync(retiredDir).sort() : []) {
    const where = `content/retired/${file}`;
    try {
      if (!file.endsWith(".json")) throw new Error("expected <queued>.json");
      const day = parseQueuedDay(JSON.parse(readFileSync(join(retiredDir, file), "utf8")), file);
      if (fileOf.has(day.queued)) throw new Error(`is still queued as ${fileOf.get(day.queued)}`);
      for (const [i, slot] of day.puzzles.entries()) {
        const game = games.get(slot.game);
        if (!game) throw new Error(`puzzle ${i + 1}: unknown game "${slot.game}"`);
        let mod = modules.get(game.id);
        if (!mod) {
          mod = await loadContentModule(game);
          modules.set(game.id, mod);
        }
        const keys = mod.contentKeys(mod.parsePuzzle(slot.puzzle) as never);
        keyed.push({ puzzleNumber: 0, label: `retired ${file}`, slot: i + 1, game: game.id, keys });
      }
    } catch (err) {
      problems.push(`${where}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (existsSync(retiredPuzzlesFile)) {
    try {
      const retired = parseRetiredPuzzles(JSON.parse(readFileSync(retiredPuzzlesFile, "utf8")));
      for (const [i, { game: id, puzzle }] of retired.entries()) {
        const at = `content/retired-puzzles.json puzzle ${i + 1}`;
        const game = games.get(id);
        if (!game) {
          problems.push(`${at}: unknown game "${id}"`);
          continue;
        }
        try {
          let mod = modules.get(game.id);
          if (!mod) {
            mod = await loadContentModule(game);
            modules.set(game.id, mod);
          }
          const keys = mod.contentKeys(mod.parsePuzzle(puzzle) as never);
          keyed.push({ puzzleNumber: 0, label: `retired puzzle ${i + 1}`, slot: 1, game: game.id, keys });
        } catch (err) {
          problems.push(`${at}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } catch (err) {
      problems.push(`content/retired-puzzles.json: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  problems.push(...findRepeats(keyed));
  if (problems.length) throw new Error(problems.join("\n"));
  return { schedule, keyed, files };
}

/** Each day's free random game (`content/free.json`, written by `pnpm free-games`). */
export function readFreePicks(): FreePicks {
  return existsSync(freeFile) ? parseFreePicks(JSON.parse(readFileSync(freeFile, "utf8"))) : {};
}

/** What the picks should be for this queue and library; `changes` is empty when `content/free.json` is up to date. */
export function planFree(schedule: readonly ScheduledDay[], levels: CheckedLevels, rng: () => number): FreePlan {
  return planFreeLevels({
    days: schedule.map((d) => ({ puzzleNumber: d.puzzleNumber, queued: d.queued, games: d.puzzles.map((p) => p.game) })),
    levels: [...levels.files.values()].flatMap((f) => f.levels.map((l) => ({ game: f.game, level: l.id }))),
    picks: readFreePicks(),
    today: puzzleNumberAt(),
    rng,
  });
}

export interface CheckedLevels {
  /** Valid level files by game id. */
  files: Map<string, LevelFile>;
  /** Keys of every level, for reports. */
  keyed: KeyedLevel[];
}

/**
 * Read and check every content/levels/<game-id>.json: its shape, that the
 * game exists, every level's payload with the game's own `parsePuzzle`, and
 * that no level shares an answer or content with a queued daily puzzle or
 * another level of its game. Throws with every problem found.
 */
export async function readCheckedLevels(games: Map<string, GameMeta>, queued: readonly KeyedPuzzle[]): Promise<CheckedLevels> {
  const files = new Map<string, LevelFile>();
  const keyed: KeyedLevel[] = [];
  if (!existsSync(levelsDir)) return { files, keyed };
  const problems: string[] = [];
  for (const file of readdirSync(levelsDir).sort()) {
    if (file.endsWith(".md")) continue;
    const where = `content/levels/${file}`;
    try {
      if (!file.endsWith(".json")) throw new Error("expected <game-id>.json");
      const parsed = parseLevelFile(JSON.parse(readFileSync(join(levelsDir, file), "utf8")), file);
      const game = games.get(parsed.game);
      if (!game) throw new Error(`unknown game "${parsed.game}" (no games/*/package.json with that purrhaps.id)`);
      const mod = await loadContentModule(game);
      let ok = true;
      for (const level of parsed.levels) {
        const at = `${where} level ${level.id} ("${level.name}")`;
        try {
          const puzzle = mod.parsePuzzle(level.puzzle) as never;
          keyed.push({ game: game.id, where: at, keys: mod.contentKeys(puzzle) });
        } catch (err) {
          ok = false;
          problems.push(`${at}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      if (ok) files.set(parsed.game, parsed);
    } catch (err) {
      problems.push(`${where}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  problems.push(...findLevelRepeats(queued, keyed));
  if (problems.length) throw new Error(problems.join("\n"));
  return { files, keyed };
}
