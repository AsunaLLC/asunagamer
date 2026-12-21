/**
 * Is the live site serving today's and tomorrow's puzzles?
 *
 *   pnpm health                       # https://purrhaps.io
 *   pnpm health --url http://localhost:3000   # a local build (staging is behind Access)
 *
 * Fetches the home page, both days' manifests (validated with parseManifest)
 * and every game bundle they name. Exits 1 and lists what failed. Run on a
 * schedule by .github/workflows/health.yml.
 */
import { gameEntryPath, manifestPath, parseManifest, puzzleNumberAt } from "../packages/core/src/index";

const flag = process.argv.indexOf("--url");
const site = (flag >= 0 ? process.argv[flag + 1] : undefined) ?? "https://purrhaps.io";
const base = site.replace(/\/$/, "");
const cdn = `${base}/cdn`;

const problems: string[] = [];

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

async function checkDay(n: number, label: string): Promise<void> {
  const url = `${cdn}/${manifestPath(n)}`;
  const res = await get(url);
  if (!res) {
    problems.push(`${label} (#${n}) has no manifest`);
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

async function main(): Promise<void> {
  const today = puzzleNumberAt();
  await get(`${base}/`);
  await checkDay(today, "Today");
  await checkDay(today + 1, "Tomorrow");
  if (problems.length) {
    console.error(`Health check failed for ${base}:`);
    for (const p of problems) console.error(`- ${p}`);
    process.exit(1);
  }
  console.log(`${base} is healthy.`);
}

void main();
