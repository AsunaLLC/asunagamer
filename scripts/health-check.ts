/**
 * Is the live site serving the puzzles it should, and none it shouldn't?
 *
 * - today's day, always;
 * - tomorrow's deployed and waiting, once it is due (RELEASE_DEADLINE_HOURS
 *   before midnight Seattle time, packages/core/src/publish.ts); before that
 *   its absence is normal;
 * - the Premium lock is on (apps/web/edge/lock.ts): without an account,
 *   yesterday, a random-game level and every later day are refused;
 * - tomorrow isn't announced before its release window, nor any later day;
 * - today's encrypted backup opens (needs NEXT_PUBLIC_SUPABASE_URL and
 *   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; skipped without them).
 *
 *   pnpm health                                           # https://purrhaps.io, now
 *   pnpm health --url http://localhost:3000 --unlocked    # a local build, which has no lock (staging is behind Access)
 *   pnpm health --now 2026-12-24T05:00:00Z                # judge the live site as if at another time
 *
 * Fetches the home page, the manifests (validated with parseManifest) and every
 * game bundle they name. Exits 1 and lists what failed. Run by
 * .github/workflows/health.yml, on a schedule and after every scheduled
 * production run.
 */
import { appendFileSync } from "node:fs";
import {
  gameEntryPath,
  type GameRef,
  inReleaseWindow,
  levelManifestPath,
  manifestPath,
  parseManifest,
  puzzleNumberAt,
  releaseDue,
} from "../packages/core/src/index";
import { liveDay } from "./live-day";

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const site = arg("--url") ?? "https://purrhaps.io";
const lockExpected = !process.argv.includes("--unlocked");
const now = arg("--now") ? new Date(arg("--now")!) : new Date();
const base = site.replace(/\/$/, "");
const cdn = `${base}/cdn`;

const problems: string[] = [];
/** Days that should be deployed and aren't: the only failure a deploy can fix (not an outage). */
const missing: number[] = [];

async function get(url: string): Promise<Response | null> {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20000) });
    if (!res.ok) problems.push(`${url}: HTTP ${res.status}`);
    return res.ok ? res : null;
  } catch (err) {
    problems.push(`${url}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

const checkBundles = (games: readonly GameRef[]) => Promise.all(games.map((g) => get(`${cdn}/${gameEntryPath(g)}`)));

async function checkDay(n: number, label: string): Promise<void> {
  const url = `${cdn}/${manifestPath(n)}`;
  const res = await get(url);
  if (!res) {
    problems.push(`${label} (#${n}) has no manifest`);
    // The lock's own "not-found"; its Function being down is a plain 404 page, which a deploy can't fix.
    if ((await liveDay(base, n)).undeployed) missing.push(n);
    return;
  }
  try {
    const manifest = parseManifest(await res.json());
    await checkBundles(manifest.puzzles.map((p) => p.game));
    console.log(`${label} #${n}: ${manifest.puzzles.map((p) => `${p.game.id}@${p.game.version}`).join(", ")}`);
    if (!lockExpected) return;
    const free = manifest.freeLevel?.puzzle.game;
    if (!free) problems.push(`${label} (#${n}) has no free random game (pnpm free-games)`);
    else await checkBundles([free]);
  } catch (err) {
    problems.push(`${label} (#${n}) manifest is invalid: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** Tomorrow: deployed (in the public catalog) with its games, but its puzzles kept back until midnight. */
async function checkTomorrow(n: number): Promise<void> {
  const { listed, games, puzzles } = await liveDay(base, n);
  if (listed && !inReleaseWindow(now)) problems.push(`Tomorrow (#${n}) is announced before its release window`);
  if (!listed) {
    if (releaseDue(now)) {
      problems.push(`Tomorrow (#${n}) isn't deployed`);
      missing.push(n);
    } else console.log(`Tomorrow #${n}: not due yet`);
    return;
  }
  if (puzzles === "missing") problems.push(`Tomorrow (#${n}) is announced but has no puzzles`);
  await checkBundles(games);
  console.log(`Tomorrow #${n}: ${puzzles}, ${games.map((g) => `${g.id}@${g.version}`).join(", ")}`);
}

async function checkLock(today: number): Promise<void> {
  const refused = async (path: string) => (await fetch(`${cdn}/${path}`, { signal: AbortSignal.timeout(20000) })).status === 401;
  if (today > 1 && !(await refused(manifestPath(today - 1)))) problems.push(`Yesterday (#${today - 1}) isn't locked: past days are Premium`);
  if (!(await refused(levelManifestPath("fat-cat", "l1")))) problems.push("Random-game levels aren't locked: they are Premium");
  for (const n of [today + 1, today + 2, today + 3]) {
    if ((await liveDay(base, n)).puzzles === "open") problems.push(`#${n} can be opened now: its answers are out early`);
  }
}

/** The way today still loads if the lock's server is down (docs/premium-lock.md). */
async function checkBackup(today: number): Promise<void> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return;
  process.env.NEXT_PUBLIC_CDN_BASE_URL = cdn;
  const { fetchBackupDay } = await import("../apps/web/src/lib/backupDay");
  if (!parseManifest(await fetchBackupDay(today)).freeLevel) problems.push("Today's backup has no free random game");
  console.log(`Backup of #${today}: opens`);
}

async function main(): Promise<void> {
  const today = puzzleNumberAt(now);
  await get(`${base}/`);
  // Before Day 1 there is no today: only Day 1 may be waiting.
  const launched = today >= 1;
  if (launched) await checkDay(today, "Today");
  else console.log("Before Day 1: no puzzles yet");
  // The lock opens a day at midnight even if its deploy never ran, but without its backup or its place in All days.
  if (launched && !missing.includes(today) && !(await liveDay(base, today)).listed) {
    problems.push(`Today (#${today}) plays, but was never deployed`);
    missing.push(today);
  }
  await checkTomorrow(today + 1);
  if ((await liveDay(base, today + 2)).listed) problems.push(`#${today + 2} is announced two days early`);
  if (lockExpected) {
    await checkLock(today);
    if (launched) await checkBackup(today).catch((err: unknown) => problems.push(`Today's backup doesn't open: ${err instanceof Error ? err.message : String(err)}`));
  }
  // For .github/workflows/health.yml: a missing day starts a production deploy.
  if (process.env.GITHUB_OUTPUT && missing.length) appendFileSync(process.env.GITHUB_OUTPUT, `missing=${missing.join(",")}\n`);
  if (problems.length) {
    console.error(`Health check failed for ${base}:`);
    for (const p of problems) console.error(`- ${p}`);
    process.exit(1);
  }
  console.log(`${base} is healthy.`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
