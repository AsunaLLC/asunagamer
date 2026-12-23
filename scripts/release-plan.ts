/**
 * Should this scheduled production run deploy? Asks purrhaps.io which days it
 * serves, counts the queue in content/daily/ and decides with releasePlan()
 * (packages/core/src/publish.ts). Writes `deploy=true|false` to $GITHUB_OUTPUT.
 *
 *   pnpm release:plan                                 # now, against purrhaps.io
 *   pnpm release:plan --now 2026-12-24T06:47:00Z      # dry run at another time
 *   pnpm release:plan --production <sha> --main <sha> # default: origin/production, HEAD
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { manifestPath, puzzleNumberAt, releasePlan } from "../packages/core/src/index";
import { root } from "./content-lib";

const { values: args } = parseArgs({
  options: {
    site: { type: "string", default: "https://purrhaps.io" },
    now: { type: "string" },
    production: { type: "string" },
    main: { type: "string" },
  },
});

const now = args.now ? new Date(args.now) : new Date();
if (Number.isNaN(now.getTime())) throw new Error("--now expects an ISO time");

const git = (...a: string[]) => {
  try {
    return execFileSync("git", a, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};

async function isServed(n: number): Promise<boolean> {
  const url = `${args.site.replace(/\/$/, "")}/cdn/${manifestPath(n)}`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  return res.ok;
}

async function main(): Promise<void> {
  const today = puzzleNumberAt(now);
  const days = [today, today + 1];
  const served = new Map(await Promise.all(days.map(async (n) => [n, await isServed(n)] as const)));
  const queued = readdirSync(join(root, "content/daily")).filter((f) => f.endsWith(".json")).length;
  const plan = releasePlan({
    now,
    served: (n) => served.get(n) ?? false,
    queued,
    productionSha: args.production ?? git("rev-parse", "origin/production"),
    mainSha: args.main ?? git("rev-parse", "HEAD"),
  });
  console.log(`${now.toISOString()}: today #${today}; live ${days.map((n) => `#${n} ${served.get(n) ? "yes" : "no"}`).join(", ")}; queue #1-#${queued}`);
  console.log(`${plan.deploy ? "Deploy" : "Skip"}: ${plan.reason}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `deploy=${plan.deploy}\n`);
}

void main();
