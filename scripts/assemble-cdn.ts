/**
 * Assemble the "CDN" tree that the host app loads games and puzzles from:
 *
 *   apps/web/public/cdn/
 *     games/{id}/{version}/index.html     ← games/<pkg>/dist
 *     daily/{n}/manifest.json             ← content/daily/<queued>.json + game metadata
 *     daily/catalog.json                  ← published days index for the game browser
 *     levels/{game}/{level}.json          ← content/levels/<game-id>.json, one per level
 *     levels/catalog.json                 ← every game's levels, for the random spin
 *
 * Next.js copies public/ into the static export, so the static host serves the
 * shell and the CDN tree from one site. The layout is the same one a real CDN
 * (e.g. Azure Blob behind Front Door) would hold, so moving it later is a
 * config change (NEXT_PUBLIC_CDN_BASE_URL), not a code change.
 *
 * Days are assigned automatically: each day is one file,
 * content/daily/<queued>.json, with Mewtex's three puzzles for it, and the
 * files are numbered #1, #2, … in `queued` order (see
 * packages/core/src/queue.ts). Every payload is validated by its game's
 * src/content.ts, and no game may repeat an answer or its content
 * (packages/core/src/content.ts). A day past the end of the queue gets no
 * manifest, and players see "not ready yet".
 *
 * Which days are published depends on the build (packages/core/src/publish.ts):
 * staging (NEXT_PUBLIC_SITE_ENV=staging) publishes every queued day for
 * testing; production, and any build that doesn't say otherwise, publishes
 * today, plus tomorrow inside its release window (RELEASE_LEAD_HOURS), so
 * answers never go out early.
 * `--all` publishes every day (local checks and e2e); `--through <n>` caps it.
 *
 * content/daily/ is the stand-in for the future AI content pipeline.
 *
 * content/levels/ is every game's level library (packages/core/src/levels.ts),
 * played by the random spin. Levels are checked like daily puzzles, never
 * join the queue, and never repeat a daily puzzle or each other.
 *
 * Usage: pnpm assemble [--all | --through <puzzleNumber>]
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  buildLevels,
  CATALOG_SCHEMA_VERSION,
  type CatalogDay,
  catalogPath,
  dateForPuzzleNumber,
  type DailyCatalog,
  type DailyManifest,
  gameEntryPath,
  MANIFEST_SCHEMA_VERSION,
  manifestPath,
  parseCatalog,
  publishCutoff,
  publishedDays,
  publishTierOf,
  parseManifest,
  type LevelFile,
  levelCatalogPath,
  levelManifestPath,
  type SlotManifest,
} from "../packages/core/src/index";
import { type GameMeta, readCheckedLevels, readCheckedSchedule, readGames, root } from "./content-lib";

const outDir = join(root, "apps/web/public/cdn");

function parseThrough(): number | null {
  if (process.argv.includes("--all")) return null;
  const i = process.argv.indexOf("--through");
  if (i === -1) return publishCutoff(publishTierOf(process.env.NEXT_PUBLIC_SITE_ENV));
  const n = Number(process.argv[i + 1]);
  if (!Number.isInteger(n) || n < 1) throw new Error("--through expects a positive integer");
  return n;
}

async function main() {
  const through = parseThrough();
  const games = readGames();
  const { schedule, keyed } = await readCheckedSchedule(games);
  const levels = await readCheckedLevels(games, keyed);

  rmSync(outDir, { recursive: true, force: true });

  const published = publishedDays(schedule, through);
  const publishedGames = new Set(published.flatMap((d) => d.puzzles.map((p) => p.game)));
  const bundled = new Set([...publishedGames, ...levels.files.keys()]);

  for (const id of bundled) {
    const game = games.get(id)!;
    const dist = join(game.dir, "dist");
    if (!existsSync(join(dist, "index.html"))) {
      throw new Error(`${game.id}: no build found in ${dist}. Run "pnpm build:games" first.`);
    }
    const target = join(outDir, dirname(gameEntryPath(game)));
    mkdirSync(target, { recursive: true });
    cpSync(dist, target, { recursive: true });
  }

  const catalogDays: CatalogDay[] = [];

  for (const day of published) {
    const puzzles: SlotManifest[] = day.puzzles.map((slot, i) => {
      const game = games.get(slot.game)!;
      const tagline = slot.tagline ?? game.tagline;
      return {
        slot: i + 1,
        game: { id: game.id, version: game.version },
        puzzleId: slot.puzzleId,
        title: game.title,
        ...(tagline ? { tagline } : {}),
        maxTries: game.maxTries,
        ...(game.lives === false ? { lives: false } : {}),
        rules: game.rules,
        puzzle: slot.puzzle,
      };
    });
    const header = {
      puzzleNumber: day.puzzleNumber,
      date: dateForPuzzleNumber(day.puzzleNumber),
      ...(day.note !== undefined ? { note: day.note } : {}),
    };
    const manifest: DailyManifest = { schemaVersion: MANIFEST_SCHEMA_VERSION, ...header, puzzles };
    parseManifest(manifest); // never publish something the host would reject
    const file = join(outDir, manifestPath(day.puzzleNumber));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(manifest, null, 2) + "\n");
    catalogDays.push({ ...header, puzzles: puzzles.map(({ rules: _r, puzzle: _p, ...summary }) => summary) });
  }

  const catalog: DailyCatalog = { schemaVersion: CATALOG_SCHEMA_VERSION, days: catalogDays };
  parseCatalog(catalog); // never publish something the host would reject
  const catalogFile = join(outDir, catalogPath());
  mkdirSync(dirname(catalogFile), { recursive: true });
  writeFileSync(catalogFile, JSON.stringify(catalog, null, 2) + "\n");

  const levelGames = writeLevels(games, levels.files);

  // Build logs are public: name the games only for days already live on purrhaps.io.
  const live = publishCutoff("production") ?? 0;
  const shown = published.filter((d) => d.puzzleNumber <= live);
  const later = published.length - shown.length;
  const days =
    [
      ...shown.map((d) => `#${d.puzzleNumber} ${d.puzzles.map((p) => p.game).join(" + ")}`),
      ...(later ? [`${later} later day(s), not live yet`] : []),
    ].join(", ") || "none";
  if (through === null) {
    console.log(`Published all ${published.length} queued day(s): ${days}`);
  } else {
    console.log(`Published through #${through}: ${days}`);
    const waiting = schedule.filter((d) => d.puzzleNumber > through).length;
    if (waiting) console.log(`${waiting} queued day(s) not yet published.`);
  }
  console.log(`Levels: ${levelGames.length} game(s), ${levels.keyed.length} level(s).`);
}

/** The level library: a catalog plus one manifest per level. Returns the games with levels. */
function writeLevels(games: Map<string, GameMeta>, files: Map<string, LevelFile>): string[] {
  const { catalog, manifests } = buildLevels(
    [...files.values()].map((file) => {
      const game = games.get(file.game)!;
      return {
        game: { id: game.id, version: game.version },
        title: game.title,
        ...(game.tagline ? { tagline: game.tagline } : {}),
        maxTries: game.maxTries,
        ...(game.lives === false ? { lives: false } : {}),
        rules: game.rules,
        levels: file.levels,
      };
    }),
  );
  for (const manifest of manifests) {
    const file = join(outDir, levelManifestPath(manifest.puzzle.game.id, manifest.level.id));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(manifest, null, 2) + "\n");
  }
  const catalogFile = join(outDir, levelCatalogPath());
  mkdirSync(dirname(catalogFile), { recursive: true });
  writeFileSync(catalogFile, JSON.stringify(catalog, null, 2) + "\n");
  return catalog.games.map((g) => g.game.id);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
