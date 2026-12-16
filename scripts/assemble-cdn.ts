/**
 * Assemble the "CDN" tree that the host app loads games and puzzles from:
 *
 *   apps/web/public/cdn/
 *     games/{id}/{version}/index.html     ← games/<pkg>/dist
 *     daily/{n}/manifest.json             ← content/daily/<queued>.json + game metadata
 *     daily/catalog.json                  ← published days index for the game browser
 *
 * Next.js copies public/ into the static export, so GitHub Pages serves the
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
 * TEMPORARY: the 1-day publish-ahead cutoff (`PUBLISH_AHEAD_DAYS`) is disabled
 * by default so every queued day in content/daily/ is live and browsable.
 * Pass `--through <puzzleNumber>` to cap publication explicitly, or flip
 * `PUBLISH_ALL_SCHEDULED` back to `false` to re-enable day-by-day gating.
 *
 * content/daily/ is the stand-in for the future AI content pipeline.
 *
 * Usage: pnpm assemble [--through <puzzleNumber>]
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  CATALOG_SCHEMA_VERSION,
  type CatalogDay,
  catalogPath,
  dateForPuzzleNumber,
  type DailyCatalog,
  type DailyManifest,
  gameEntryPath,
  latestPublishablePuzzleNumber,
  MANIFEST_SCHEMA_VERSION,
  manifestPath,
  parseCatalog,
  parseManifest,
  type SlotManifest,
} from "../packages/core/src/index";
import { readCheckedSchedule, readGames, root } from "./content-lib";

/** Publish tomorrow too, so a late deploy never leaves midnight without a game. */
const PUBLISH_AHEAD_DAYS = 1;

/**
 * TEMPORARY: publish every queued day in content/daily/ by default so all
 * current days are live in the game browser. Set back to `false` to restore
 * the 1-day `PUBLISH_AHEAD_DAYS` cutoff.
 */
const PUBLISH_ALL_SCHEDULED = true;

const outDir = join(root, "apps/web/public/cdn");

function parseThrough(): number | null {
  const i = process.argv.indexOf("--through");
  if (i === -1) {
    return PUBLISH_ALL_SCHEDULED ? null : latestPublishablePuzzleNumber(new Date(), PUBLISH_AHEAD_DAYS);
  }
  const n = Number(process.argv[i + 1]);
  if (!Number.isInteger(n) || n < 1) throw new Error("--through expects a positive integer");
  return n;
}

async function main() {
  const through = parseThrough();
  const games = readGames();
  const { schedule } = await readCheckedSchedule(games);

  rmSync(outDir, { recursive: true, force: true });

  const published = through === null ? schedule : schedule.filter((d) => d.puzzleNumber <= through);
  const publishedGames = new Set(published.flatMap((d) => d.puzzles.map((p) => p.game)));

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

  const days = published.map((d) => `#${d.puzzleNumber} ${d.puzzles.map((p) => p.game).join(" + ")}`).join(", ") || "none";
  if (through === null) {
    console.log(`Published all ${published.length} queued day(s): ${days}`);
  } else {
    console.log(`Published through #${through}: ${days}`);
    const waiting = schedule.filter((d) => d.puzzleNumber > through).length;
    if (waiting) console.log(`${waiting} queued day(s) not yet published.`);
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
