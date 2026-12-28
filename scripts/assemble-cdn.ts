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
 * With Premium on (NEXT_PUBLIC_PREMIUM=on and Supabase configured, from the
 * environment or apps/web/.env*), no puzzle is a public file. Every queued day
 * and level goes to apps/web/edge/generated/locked.json instead, which the
 * Pages Function serves (apps/web/edge/lock.ts), and cdn/ keeps only the game
 * bundles, the two catalogs, backup/{n}.json (encrypted copies of the days this
 * build publishes) and empty placeholders where puzzles used to be
 * (docs/premium-lock.md).
 *
 * content/daily/ is the stand-in for the future AI content pipeline.
 *
 * content/levels/ is every game's level library (packages/core/src/levels.ts),
 * played by the random spin. Levels are checked like daily puzzles, never
 * join the queue, and never repeat a daily puzzle or each other.
 *
 * Each day has a free random game (content/free.json, packages/core/src/freeLevel.ts).
 * The Function adds it to a day's manifest only while that day is today, and
 * the encrypted backup carries it too.
 *
 * `--open` keeps every puzzle a public file even with Premium on, for `next
 * dev`, which can't run the Function. Never deploy that.
 *
 * Usage: pnpm assemble [--all | --through <puzzleNumber>] [--open]
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { type LockConfig, withFreeLevel } from "../apps/web/edge/lock";
import {
  backupPath,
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
  puzzleNumberAt,
  parseManifest,
  type LevelFile,
  levelCatalogPath,
  levelManifestPath,
  type SlotManifest,
} from "../packages/core/src/index";
import { encryptDay } from "./backup-day";
import { type GameMeta, readCheckedLevels, readCheckedSchedule, readFreePicks, readGames, root } from "./content-lib";

const webDir = join(root, "apps/web");
const outDir = join(webDir, "public/cdn");
const lockedFile = join(webDir, "edge/generated/locked.json");
/** Workers' free plan takes 3 MB compressed. Fail while there is still room to move the payloads out. */
const MAX_LOCKED_GZIP = 2_500_000;

/**
 * Days that get a placeholder file (`writePlaceholders`): more than were ever
 * public files, and a fixed number so it says nothing about the queue.
 */
const PLACEHOLDER_DAYS = 60;

/** The lock's settings, read as `next build` reads them so the site and its Function always agree. */
function readLockConfig(): LockConfig {
  for (const name of [".env.production.local", ".env.local", ".env.production", ".env"]) {
    const file = join(webDir, name);
    if (existsSync(file)) process.loadEnvFile(file); // never overrides what is already set
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  return {
    premium: !process.argv.includes("--open") && process.env.NEXT_PUBLIC_PREMIUM === "on" && supabaseUrl !== "" && supabaseKey !== "",
    devFuture: publishTierOf(process.env.NEXT_PUBLIC_SITE_ENV) === "staging",
    supabaseUrl,
    supabaseKey,
  };
}

function writeJson(file: string, value: unknown): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}

function parseThrough(): number | null {
  if (process.argv.includes("--all")) return null;
  const i = process.argv.indexOf("--through");
  if (i === -1) return publishCutoff(publishTierOf(process.env.NEXT_PUBLIC_SITE_ENV));
  const n = Number(process.argv[i + 1]);
  if (!Number.isInteger(n) || n < 1) throw new Error("--through expects a positive integer");
  return n;
}

async function main() {
  const config = readLockConfig();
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
  /** Every payload by CDN path. With Premium on, only the Function may serve them. */
  const payloads: Record<string, string> = {};
  const writePayload = (path: string, manifest: unknown) => {
    payloads[path] = JSON.stringify(manifest);
    if (!config.premium) writeJson(join(outDir, path), manifest);
  };
  const levelGames = writeLevels(games, levels.files, writePayload);
  const free: Record<string, string> = {};
  const picks = readFreePicks();
  const publishedNumbers = new Set(published.map((d) => d.puzzleNumber));

  // The Function holds the whole queue, so a day opens at its midnight even if no deploy ran.
  for (const day of config.premium ? schedule : published) {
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
    writePayload(manifestPath(day.puzzleNumber), manifest);
    // A pick whose level is gone leaves the day without one (`pnpm mewtex check` catches it before a deploy).
    const [game = "", level = ""] = picks[day.queued]?.split("/") ?? [];
    const freePath = levelManifestPath(game, level);
    if (payloads[freePath]) free[day.puzzleNumber] = freePath;
    if (process.argv.includes("--open")) {
      writeJson(join(outDir, manifestPath(day.puzzleNumber)), JSON.parse(withFreeLevel(payloads[manifestPath(day.puzzleNumber)]!, payloads[freePath])));
    }
    if (!publishedNumbers.has(day.puzzleNumber)) continue;
    catalogDays.push({ ...header, puzzles: puzzles.map(({ rules: _r, puzzle: _p, ...summary }) => summary) });
  }

  const catalog: DailyCatalog = { schemaVersion: CATALOG_SCHEMA_VERSION, days: catalogDays };
  parseCatalog(catalog); // never publish something the host would reject
  writeJson(join(outDir, catalogPath()), catalog);

  writeLock(config, config.premium ? payloads : {}, free, publishedDays(schedule, publishCutoff("production")).at(-1)?.puzzleNumber ?? 0);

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
function writeLevels(
  games: Map<string, GameMeta>,
  files: Map<string, LevelFile>,
  writePayload: (path: string, manifest: unknown) => void,
): string[] {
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
    writePayload(levelManifestPath(manifest.puzzle.game.id, manifest.level.id), manifest);
  }
  writeJson(join(outDir, levelCatalogPath()), catalog);
  return catalog.games.map((g) => g.game.id);
}

/**
 * What the Pages Function needs: its payloads, which requests reach it
 * (_routes.json; everything else stays free, unlimited static files), and the
 * encrypted backups of today and later days up to `newest`.
 */
function writeLock(config: LockConfig, files: Record<string, string>, free: Record<string, string>, newest: number): void {
  const size = gzipSync(JSON.stringify(files)).length;
  if (size > MAX_LOCKED_GZIP) {
    throw new Error(`The locked puzzles are ${size} bytes compressed, close to the 3 MB a free Worker may be (docs/premium-lock.md).`);
  }
  const staging = publishTierOf(process.env.NEXT_PUBLIC_SITE_ENV) === "staging";
  writeJson(lockedFile, { config, files, free });
  writeJson(join(webDir, "public/_routes.json"), {
    version: 1,
    // Staging also signs devs in through Cloudflare Access (functions/api/access-token.ts).
    include: ["/cdn/daily/*", "/cdn/levels/*", ...(staging ? ["/api/access-token"] : [])],
    exclude: config.premium ? ["/cdn/daily/catalog.json", "/cdn/levels/catalog.json"] : ["/cdn/*"],
  });
  if (existsSync(join(webDir, "public/_worker.js"))) throw new Error("A public/_worker.js makes Pages ignore functions/, the Premium lock.");
  if (!config.premium) return;
  writePlaceholders(Object.keys(files));

  const secret = process.env.DAY_KEY_SECRET;
  if (secret === undefined) {
    console.log("No DAY_KEY_SECRET: this build has no backup of today (fine locally, never for a deploy).");
  } else {
    // Today and, in its release window, tomorrow: the days this deployment may have to stand in for.
    for (let n = puzzleNumberAt(); n <= newest; n++) {
      const manifest = files[manifestPath(n)];
      if (manifest) writeJson(join(outDir, backupPath(n)), encryptDay(dateForPuzzleNumber(n), withFreeLevel(manifest, files[free[n] ?? ""]), secret));
    }
  }
  console.log(`Premium lock: ${Object.keys(files).length} puzzle file(s) in the Function, ${Math.round(size / 1024)} KB compressed.`);
}

/**
 * An empty answer at every address a puzzle had as a public file. Cloudflare
 * Pages keeps serving files an earlier deployment had, for up to a week, when
 * the current one has nothing at that address. The Function comes first, so
 * this only matters when it can't run; then these are served, not old puzzles.
 */
function writePlaceholders(locked: readonly string[]): void {
  const days = Array.from({ length: PLACEHOLDER_DAYS }, (_, i) => manifestPath(i + 1));
  for (const path of [...days, ...locked.filter((p) => p.startsWith("levels/"))]) {
    writeJson(join(outDir, path), { error: "unavailable" });
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
