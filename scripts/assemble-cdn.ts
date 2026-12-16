/**
 * Assemble the "CDN" tree that the host app loads games and puzzles from:
 *
 *   apps/web/public/cdn/
 *     games/{id}/{version}/index.html     ← games/<pkg>/dist
 *     daily/{n}/manifest.json             ← one per puzzle number
 *
 * Next.js copies public/ into the static export, so GitHub Pages serves the
 * shell and the CDN tree from one site. The layout is the same one a real CDN
 * (e.g. Azure Blob behind Front Door) would hold, so moving it later is a
 * config change (NEXT_PUBLIC_CDN_BASE_URL), not a code change.
 *
 * Puzzles #1 (launch day) through latestPublishablePuzzleNumber() are
 * published: today in Seattle plus PUBLISH_AHEAD_DAYS.
 *
 * This file is the placeholder for the future AI content pipeline: today it
 * schedules Word Hunt every day from content/word-hunt/answers.txt.
 *
 * Usage: pnpm assemble [--through <puzzleNumber>]
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  dateForPuzzleNumber,
  type DailyManifest,
  gameEntryPath,
  latestPublishablePuzzleNumber,
  manifestPath,
  parseManifest,
} from "../packages/core/src/index";

/**
 * TEMPORARY: 7 days ahead so the landing page's "Next day" simulator has
 * puzzles to show. Set back to 1 when the simulator is removed: future answers
 * are readable by anyone who looks at the published files.
 */
const PUBLISH_AHEAD_DAYS = 7;

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "apps/web/public/cdn");

interface GameMeta {
  dir: string;
  id: string;
  version: string;
  title: string;
  tagline?: string;
  rules: string;
  maxTries: number;
}

function readGames(): Map<string, GameMeta> {
  const games = new Map<string, GameMeta>();
  for (const name of readdirSync(join(root, "games"))) {
    const dir = join(root, "games", name);
    const pkgPath = join(dir, "package.json");
    if (!existsSync(pkgPath)) continue;
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    const meta = pkg.dailyGuesser;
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

/** Deterministic shuffle (mulberry32 + Fisher–Yates) so the schedule is stable. */
function seededShuffle<T>(items: T[], seed: number): T[] {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function wordHuntSchedule(): (n: number) => { answer: string } {
  const answers = readFileSync(join(root, "content/word-hunt/answers.txt"), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  for (const a of answers) {
    if (!/^[a-z]{5}$/.test(a)) throw new Error(`answers.txt: invalid answer "${a}"`);
  }
  const order = seededShuffle(answers, 20261201);
  return (n) => ({ answer: order[(n - 1) % order.length]! });
}

function parseThrough(): number {
  const i = process.argv.indexOf("--through");
  if (i === -1) return latestPublishablePuzzleNumber(new Date(), PUBLISH_AHEAD_DAYS);
  const n = Number(process.argv[i + 1]);
  if (!Number.isInteger(n) || n < 1) throw new Error("--through expects a positive integer");
  return n;
}

function main() {
  const through = parseThrough();
  const games = readGames();

  rmSync(outDir, { recursive: true, force: true });

  for (const game of games.values()) {
    const dist = join(game.dir, "dist");
    if (!existsSync(join(dist, "index.html"))) {
      throw new Error(`${game.id}: no build found in ${dist}. Run "pnpm build:games" first.`);
    }
    const target = join(outDir, dirname(gameEntryPath(game)));
    mkdirSync(target, { recursive: true });
    cpSync(dist, target, { recursive: true });
  }

  const wordHunt = games.get("word-hunt");
  if (!wordHunt) throw new Error("word-hunt game not found");
  const puzzleFor = wordHuntSchedule();

  for (let n = 1; n <= through; n++) {
    const manifest: DailyManifest = {
      schemaVersion: 1,
      puzzleNumber: n,
      date: dateForPuzzleNumber(n),
      game: { id: wordHunt.id, version: wordHunt.version },
      title: wordHunt.title,
      ...(wordHunt.tagline ? { tagline: wordHunt.tagline } : {}),
      rules: wordHunt.rules,
      maxTries: wordHunt.maxTries,
      puzzle: puzzleFor(n),
    };
    parseManifest(manifest); // never publish something the host would reject
    const file = join(outDir, manifestPath(n));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(manifest, null, 2) + "\n");
  }

  console.log(`Assembled ${games.size} game(s) and puzzles #1–#${through} into ${outDir}`);
}

main();
