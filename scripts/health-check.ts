/**
 * Is the live site serving the puzzles it should, and none it shouldn't?
 *
 * - today's day, always;
 * - tomorrow's, once it is due (RELEASE_DEADLINE_HOURS before midnight Seattle
 *   time, packages/core/src/publish.ts); before that its absence is normal;
 * - nothing before its release window: tomorrow outside the window, or any
 *   later day, is a failure (answers out early).
 *
 *   pnpm health                                # https://purrhaps.io, now
 *   pnpm health --url http://localhost:3000    # a local build (staging is behind Access)
 *   pnpm health --now 2026-12-24T05:00:00Z     # judge the live site as if at another time
 *
 * Fetches the home page, the manifests (validated with parseManifest) and every
 * game bundle they name. Exits 1 and lists what failed. Run by
 * .github/workflows/health.yml, on a schedule and after every scheduled
 * production run.
 */
import { appendFileSync } from "node:fs";
import {
  gameEntryPath,
  inReleaseWindow,
  manifestPath,
  parseManifest,
  puzzleNumberAt,
  releaseDue,
} from "../packages/core/src/index";

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const site = arg("--url") ?? "https://purrhaps.io";
const now = arg("--now") ? new Date(arg("--now")!) : new Date();
const base = site.replace(/\/$/, "");
const cdn = `${base}/cdn`;

const problems: string[] = [];
/** Days that should be live but 404: the only failure a deploy can fix (not an outage). */
const missing: number[] = [];

/** HTTP status of each URL fetched, so only a real 404 counts as a missing day. */
const statusOf = new Map<string, number>();

async function get(url: string): Promise<Response | null> {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20000) });
    statusOf.set(url, res.status);
    if (!res.ok) problems.push(`${url}: HTTP ${res.status}`);
    return res.ok ? res : null;
  } catch (err) {
    problems.push(`${url}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

async function checkDay(n: number, label: string): Promise<void> {
  const url = `${cdn}/${manifestPath(n)}`;
  const res = await get(url);
  if (!res) {
    problems.push(`${label} (#${n}) has no manifest`);
    if (statusOf.get(url) === 404) missing.push(n);
    return;
  }
  try {
    const manifest = parseManifest(await res.json());
    await Promise.all(manifest.puzzles.map((p) => get(`${cdn}/${gameEntryPath(p.game)}`)));
    console.log(`${label} #${n}: ${manifest.puzzles.map((p) => `${p.game.id}@${p.game.version}`).join(", ")}`);
  } catch (err) {
    problems.push(`${label} (#${n}) manifest is invalid: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** Whether a day's manifest is served, without counting its absence as a problem. */
async function served(n: number): Promise<boolean> {
  try {
    const res = await fetch(`${cdn}/${manifestPath(n)}`, { cache: "no-store", signal: AbortSignal.timeout(20000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const today = puzzleNumberAt(now);
  await get(`${base}/`);
  await checkDay(today, "Today");
  if (releaseDue(now)) {
    await checkDay(today + 1, "Tomorrow");
  } else if (await served(today + 1)) {
    if (inReleaseWindow(now)) await checkDay(today + 1, "Tomorrow");
    else problems.push(`Tomorrow (#${today + 1}) is live before its release window: its answers are out early`);
  } else {
    console.log(`Tomorrow #${today + 1}: not due yet`);
  }
  if (await served(today + 2)) problems.push(`#${today + 2} is live two days early: its answers are out early`);
  // For .github/workflows/health.yml: a missing day starts a production deploy.
  if (process.env.GITHUB_OUTPUT && missing.length) appendFileSync(process.env.GITHUB_OUTPUT, `missing=${missing.join(",")}\n`);
  if (problems.length) {
    console.error(`Health check failed for ${base}:`);
    for (const p of problems) console.error(`- ${p}`);
    process.exit(1);
  }
  console.log(`${base} is healthy.`);
}

void main();
