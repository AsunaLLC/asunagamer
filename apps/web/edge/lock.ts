/**
 * The Premium lock, on the server. Cloudflare runs this (functions/cdn/[[path]].ts)
 * for every request to a day's puzzles or a random-game level:
 *
 *   - today: free for everyone, with no account check at all;
 *   - a past day: Premium, or a day the player already finished (`can_open_day()`);
 *   - a level: Premium (`is_premium()`, which includes devs). Everyone else
 *     gets one a day, the same for all: it comes inside today's own answer;
 *   - a later day: nobody on production; on staging, devs (`is_dev()`).
 *
 * "Today" is this server's clock, never the player's. Every queued day and
 * level lives in the Function's own code (`files`) and none is a public file,
 * so no address, on any deployment, reaches one without passing here, and a
 * new day opens at midnight even if no deploy ran. Any doubt (no answer from
 * Supabase, an unexpected reply) keeps a puzzle locked. If this Function
 * itself is down, today loads from its encrypted backup (docs/premium-lock.md).
 */
import { puzzleNumberAt, puzzleStartsAt } from "../../../packages/core/src/day";
import { TRANSPORT_SECURITY_HEADERS } from "../src/lib/security-headers";

export interface LockConfig {
  /** Premium is on in this build. Off: every published day and level is a public file. */
  premium: boolean;
  /** Whether devs may open days after today: staging only. */
  devFuture: boolean;
  /** Public values, the same ones the site ships. */
  supabaseUrl: string;
  supabaseKey: string;
}

/** What `pnpm assemble` writes for the Function (apps/web/edge/generated/locked.json). */
export interface LockedBundle {
  config: LockConfig;
  /** JSON text by CDN path, e.g. "daily/3/manifest.json". */
  files: Record<string, string>;
  /** Each day's free random game, by day number: its path in `files`. */
  free: Record<string, string>;
}

export interface LockDeps extends LockedBundle {
  /** The deployment's public file for this request. */
  asset(request: Request): Promise<Response>;
  now?: () => Date;
  fetch?: typeof fetch;
}

/** Why a request was refused, as the site reads it (apps/web/src/lib/cdn.ts). */
export type LockError = "sign-in" | "premium" | "not-yet" | "not-found" | "unavailable";

/** Players' clocks are a little off: a day stays free this long before and after its midnights. */
export const CLOCK_GRACE_MS = 10 * 60_000;
const CHECK_TIMEOUT_MS = 5_000;

const DAY = /^\/cdn\/daily\/([1-9][0-9]{0,5})\/manifest\.json$/;
const LEVEL = /^\/cdn\/(levels\/[a-z0-9-]{1,64}\/[a-z0-9-]{1,32}\.json)$/;
const PUBLIC = new Set(["/cdn/daily/catalog.json", "/cdn/levels/catalog.json"]);

const STATUS: Record<LockError, number> = { "sign-in": 401, premium: 403, "not-yet": 404, "not-found": 404, unavailable: 503 };
/** Pages' _headers file doesn't apply to a Function's answers. */
const HEADERS = {
  ...TRANSPORT_SECURITY_HEADERS,
  "Content-Type": "application/json",
  "Cache-Control": "private, no-store",
  Vary: "Authorization",
};

const refuse = (error: LockError) => new Response(JSON.stringify({ error }), { status: STATUS[error], headers: HEADERS });

type Answer = "yes" | "no" | "sign-in" | "unavailable";

/** Ask a yes/no database function as the player. Only a literal `true` is a yes. */
async function ask(request: Request, deps: LockDeps, fn: string, args: object = {}): Promise<Answer> {
  const authorization = request.headers.get("Authorization");
  if (!authorization || !/^Bearer [\w.-]+$/.test(authorization)) return "sign-in";
  const { supabaseUrl, supabaseKey } = deps.config;
  try {
    const res = await (deps.fetch ?? fetch)(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: supabaseKey, Authorization: authorization, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    if (res.status === 401 || res.status === 403) return "sign-in";
    if (!res.ok) return "unavailable";
    return (await res.json()) === true ? "yes" : "no";
  } catch {
    return "unavailable";
  }
}

function puzzleIds(manifest: string): string[] {
  const { puzzles } = JSON.parse(manifest) as { puzzles: { puzzleId: string }[] };
  return puzzles.map((p) => p.puzzleId);
}

export async function handleLocked(request: Request, deps: LockDeps): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { ...TRANSPORT_SECURITY_HEADERS, Allow: "GET, HEAD" } });
  }
  const { pathname } = new URL(request.url);
  if (!deps.config.premium || PUBLIC.has(pathname)) return deps.asset(request);

  const level = LEVEL.exec(pathname)?.[1];
  if (level) {
    const file = deps.files[level];
    if (file === undefined) return refuse("not-found");
    return answer(await ask(request, deps, "is_premium"), file);
  }

  const day = Number(DAY.exec(pathname)?.[1]);
  // Anything else (an odd spelling of a real path, say) is not a file here.
  if (!day) return refuse("not-found");
  const file = deps.files[`daily/${day}/manifest.json`];

  const now = (deps.now?.() ?? new Date()).getTime();
  const oldestFree = puzzleNumberAt(new Date(now - CLOCK_GRACE_MS));
  const newestFree = puzzleNumberAt(new Date(now + CLOCK_GRACE_MS));
  if (day > newestFree) {
    if (file !== undefined && deps.config.devFuture) {
      const dev = await ask(request, deps, "is_dev");
      if (dev === "yes" || dev === "unavailable") return answer(dev, file);
    }
    // Tomorrow says it is waiting, so the health check can tell; how far the queue goes stays private.
    return refuse(file !== undefined && day === newestFree + 1 ? "not-yet" : "not-found");
  }
  if (file === undefined) return refuse("not-found");
  if (day >= oldestFree) return answer("yes", withFreeLevel(file, deps.files[deps.free[day] ?? ""]));
  return answer(
    await ask(request, deps, "can_open_day", {
      puzzle_ids: puzzleIds(file),
      free_from: new Date(puzzleStartsAt(day).getTime() - CLOCK_GRACE_MS).toISOString(),
      free_until: new Date(puzzleStartsAt(day + 1).getTime() + CLOCK_GRACE_MS).toISOString(),
    }),
    file,
  );
}

/** Today's manifest with its free random game added. A day's manifest never carries it once the day is over. */
export function withFreeLevel(manifest: string, level: string | undefined): string {
  return level === undefined ? manifest : `${manifest.slice(0, -1)},"freeLevel":${level}}`;
}

function answer(allowed: Answer, file: string): Response {
  if (allowed === "yes") return new Response(file, { headers: HEADERS });
  return refuse(allowed === "no" ? "premium" : allowed);
}
