/**
 * pnpm rollup:health: is the hourly usage rollup (pg_cron `rollup-events`,
 * :07 every hour) still working? Reads `rollup_health()` with the public key,
 * so it needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
 * Part of the health check (.github/workflows/health.yml): a failure opens its
 * issue. It went unnoticed for two days once (December 2026).
 */
import { pathToFileURL } from "node:url";

export interface RollupHealth {
  lastRunAt: string | null;
  lastStatus: string | null;
  lastSuccessAt: string | null;
}

/** Two missed hourly runs before alerting, so one late start doesn't. */
export const MAX_SINCE_SUCCESS_MS = 2.5 * 3_600_000;

export function parseRollupHealth(value: unknown): RollupHealth {
  const field = (o: Record<string, unknown>, k: string): string | null => {
    const v = o[k];
    if (v === null || v === undefined) return null;
    if (typeof v !== "string") throw new Error(`rollup_health: ${k} isn't a string`);
    return v;
  };
  if (value === null) throw new Error("rollup_health: no rollup-events job is scheduled");
  if (typeof value !== "object" || Array.isArray(value)) throw new Error("rollup_health: unexpected reply");
  const o = value as Record<string, unknown>;
  return { lastRunAt: field(o, "lastRunAt"), lastStatus: field(o, "lastStatus"), lastSuccessAt: field(o, "lastSuccessAt") };
}

/** What's wrong with the rollup, or null if it's working. */
export function rollupProblem(health: RollupHealth, now: Date): string | null {
  if (health.lastStatus === "failed") {
    const since = health.lastSuccessAt ? `; last worked ${health.lastSuccessAt}` : "";
    return `The hourly usage rollup failed at ${health.lastRunAt}${since}`;
  }
  if (!health.lastSuccessAt) return "The hourly usage rollup has never worked";
  const age = now.getTime() - Date.parse(health.lastSuccessAt);
  if (!(age <= MAX_SINCE_SUCCESS_MS)) return `The hourly usage rollup hasn't run since ${health.lastSuccessAt}`;
  return null;
}

async function main(): Promise<number> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    console.error("Usage rollup: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are required");
    return 2;
  }
  const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/rollup_health`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    console.error(`Usage rollup: rollup_health answered ${res.status}`);
    return 1;
  }
  const health = parseRollupHealth(await res.json());
  const problem = rollupProblem(health, new Date());
  if (problem) {
    console.error(`Usage rollup: ${problem}`);
    return 1;
  }
  console.log(`Usage rollup: working (last run ${health.lastSuccessAt})`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (err: unknown) => {
      console.error(`Usage rollup: ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 1;
    },
  );
}
