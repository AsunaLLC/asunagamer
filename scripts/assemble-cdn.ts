/**
 * Assemble the "CDN" tree that the host app loads games and puzzles from:
 *
 *   apps/web/public/cdn/
 *     games/{id}/{version}/index.html     ← games/<pkg>/dist
 *     daily/{n}/manifest.json             ← content/daily/<n>.json + game metadata
 *     daily/catalog.json                  ← published games index for the game browser
 *
 * Next.js copies public/ into the static export, so GitHub Pages serves the
 * shell and the CDN tree from one site. The layout is the same one a real CDN
 * (e.g. Azure Blob behind Front Door) would hold, so moving it later is a
 * config change (NEXT_PUBLIC_CDN_BASE_URL), not a code change.
 *
 * Each puzzle day is a brand-new game: a game id may be scheduled on exactly
 * one day. A day with no content file gets no manifest, and players see
 * "not ready yet".
 *
 * TEMPORARY: the 1-day publish-ahead cutoff (`PUBLISH_AHEAD_DAYS`) is disabled
 * by default so all scheduled days in content/daily/ are live and browsable.
 * Pass `--through <puzzleNumber>` to cap publication explicitly, or flip
 * `PUBLISH_ALL_SCHEDULED` back to `false` to re-enable day-by-day gating.
 *
 * content/daily/ is the stand-in for the future AI content pipeline.
 *
 * Usage: pnpm assemble [--through <puzzleNumber>]
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CATALOG_SCHEMA_VERSION,
  type CatalogEntry,
  catalogPath,
  dateForPuzzleNumber,
  type DailyCatalog,
  type DailyManifest,
  gameEntryPath,
  latestPublishablePuzzleNumber,
  manifestPath,
  parseCatalog,
  parseManifest,
} from "../packages/core/src/index";

/** Publish tomorrow too, so a late deploy never leaves midnight without a game. */
const PUBLISH_AHEAD_DAYS = 1;

/**
 * TEMPORARY: publish every scheduled day in content/daily/ by default so all
 * current games are live in the game browser. Set back to `false` to restore
 * the 1-day `PUBLISH_AHEAD_DAYS` cutoff.
 */
const PUBLISH_ALL_SCHEDULED = true;

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "apps/web/public/cdn");
const contentDir = join(root, "content/daily");

interface GameMeta {
  dir: string;
  id: string;
  version: string;
  title: string;
  tagline?: string;
  rules: string;
  maxTries: number;
}

interface DayContent {
  puzzleNumber: number;
  game: string;
  puzzle: unknown;
}

function readGames(): Map<string, GameMeta> {
  const games = new Map<string, GameMeta>();
  for (const name of readdirSync(join(root, "games"))) {
    const dir = join(root, "games", name);
    const pkgPath = join(dir, "package.json");
    if (!existsSync(pkgPath)) continue;
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    const meta = pkg.purrhaps;
    if (!meta) continue;
    games.set(meta.id, {
      dir,
      id: meta.id,
      version: pkg.version,
      title: meta.title,
      tagline: meta.tagline,
      rules: meta.rules,
      maxTries: meta.maxTries,
    });
  }
  return games;
}

function readSchedule(games: Map<string, GameMeta>): DayContent[] {
  const days: DayContent[] = [];
  const usedBy = new Map<string, number>();
  for (const file of readdirSync(contentDir)) {
    const match = /^([1-9][0-9]*)\.json$/.exec(file);
    if (!match) throw new Error(`content/daily/${file}: expected <puzzleNumber>.json`);
    const puzzleNumber = Number(match[1]);
    const raw = JSON.parse(readFileSync(join(contentDir, file), "utf8"));
    if (typeof raw.game !== "string" || !games.has(raw.game)) {
      throw new Error(`content/daily/${file}: unknown game "${raw.game}"`);
    }
    if (raw.puzzle === undefined) throw new Error(`content/daily/${file}: missing "puzzle"`);
    const previous = usedBy.get(raw.game);
    if (previous !== undefined) {
      throw new Error(
        `content/daily/${file}: game "${raw.game}" is already puzzle #${previous}. Every day must be a new game.`,
      );
    }
    usedBy.set(raw.game, puzzleNumber);
    days.push({ puzzleNumber, game: raw.game, puzzle: raw.puzzle });
  }
  return days.sort((a, b) => a.puzzleNumber - b.puzzleNumber);
}

function parseThrough(): number | null {
  const i = process.argv.indexOf("--through");
  if (i === -1) {
    return PUBLISH_ALL_SCHEDULED ? null : latestPublishablePuzzleNumber(new Date(), PUBLISH_AHEAD_DAYS);
  }
  const n = Number(process.argv[i + 1]);
  if (!Number.isInteger(n) || n < 1) throw new Error("--through expects a positive integer");
  return n;
}

function main() {
  const through = parseThrough();
  const games = readGames();
  const schedule = readSchedule(games);

  rmSync(outDir, { recursive: true, force: true });

  const published = through === null ? schedule : schedule.filter((d) => d.puzzleNumber <= through);
  const publishedGames = new Set(published.map((d) => d.game));

  for (const id of publishedGames) {
    const game = games.get(id)!;
    const dist = join(game.dir, "dist");
    if (!existsSync(join(dist, "index.html"))) {
      throw new Error(`${game.id}: no build found in ${dist}. Run "pnpm build:games" first.`);
    }
    const target = join(outDir, dirname(gameEntryPath(game)));
    mkdirSync(target, { recursive: true });
    cpSync(dist, target, { recursive: true });
  }

  const catalogEntries: CatalogEntry[] = [];

  for (const day of published) {
    const game = games.get(day.game)!;
    const entry: CatalogEntry = {
      puzzleNumber: day.puzzleNumber,
      date: dateForPuzzleNumber(day.puzzleNumber),
      game: { id: game.id, version: game.version },
      title: game.title,
      ...(game.tagline ? { tagline: game.tagline } : {}),
      maxTries: game.maxTries,
    };
    const manifest: DailyManifest = {
      schemaVersion: 1,
      ...entry,
      rules: game.rules,
      puzzle: day.puzzle,
    };
    parseManifest(manifest); // never publish something the host would reject
    const file = join(outDir, manifestPath(day.puzzleNumber));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(manifest, null, 2) + "\n");
    catalogEntries.push(entry);
  }

  const catalog: DailyCatalog = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    entries: catalogEntries,
  };
  parseCatalog(catalog); // never publish something the host would reject
  const catalogFile = join(outDir, catalogPath());
  mkdirSync(dirname(catalogFile), { recursive: true });
  writeFileSync(catalogFile, JSON.stringify(catalog, null, 2) + "\n");

  const days = published.map((d) => `#${d.puzzleNumber} ${d.game}`).join(", ") || "none";
  if (through === null) {
    console.log(`Published all ${published.length} scheduled day(s): ${days}`);
  } else {
    console.log(`Published through #${through}: ${days}`);
    const waiting = schedule.filter((d) => d.puzzleNumber > through).length;
    if (waiting) console.log(`${waiting} scheduled day(s) not yet published.`);
  }
}

main();
