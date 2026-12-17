/**
 * Shared by `pnpm assemble` and `pnpm mewtex`: read the games and the day
 * queue, validate every payload with its game's own `src/content.ts`, and
 * check that no game repeats an answer or its content.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  type ContentKeys,
  findRepeats,
  type KeyedLevel,
  type KeyedPuzzle,
  parsePlaytestFile,
  parseQueuedDay,
  type PlaytestFile,
  playtestRepeats,
  type ScheduledDay,
  scheduleDays,
} from "../packages/core/src/index";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const contentDir = join(root, "content/daily");
export const playtestDir = join(root, "content/playtest");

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
  /** Keys of every scheduled puzzle, for reports. */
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
  problems.push(...findRepeats(keyed));
  if (problems.length) throw new Error(problems.join("\n"));
  return { schedule, keyed, files };
}

export interface CheckedPlaytest {
  /** Valid playtest files by game id. */
  files: Map<string, PlaytestFile>;
  /** Not errors: levels that reuse an answer or content of the queue or an earlier level. */
  warnings: string[];
}

/**
 * Read and check every content/playtest/<game-id>.json: its shape, that the
 * game exists, and every level's payload with the game's own `parsePuzzle`.
 * Throws with every problem found.
 */
export async function readCheckedPlaytest(games: Map<string, GameMeta>, queued: readonly KeyedPuzzle[]): Promise<CheckedPlaytest> {
  const files = new Map<string, PlaytestFile>();
  if (!existsSync(playtestDir)) return { files, warnings: [] };
  const problems: string[] = [];
  const keyed: KeyedLevel[] = [];
  for (const file of readdirSync(playtestDir).sort()) {
    if (file.endsWith(".md")) continue;
    const where = `content/playtest/${file}`;
    try {
      if (!file.endsWith(".json")) throw new Error("expected <game-id>.json");
      const parsed = parsePlaytestFile(JSON.parse(readFileSync(join(playtestDir, file), "utf8")), file);
      const game = games.get(parsed.game);
      if (!game) throw new Error(`unknown game "${parsed.game}" (no games/*/package.json with that purrhaps.id)`);
      const mod = await loadContentModule(game);
      let ok = true;
      for (const [i, level] of parsed.levels.entries()) {
        const at = `${where} level ${i + 1} ("${level.name}")`;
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
  if (problems.length) throw new Error(problems.join("\n"));
  return { files, warnings: playtestRepeats(queued, keyed) };
}
