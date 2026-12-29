// The admin dashboard's server side (the page is on staging.purrhaps.io, and
// this runs in the PRODUCTION project, next to the real data and live Stripe).
// Admins only: the caller's session must pass is_dev() in the project that
// issued it, this one or the staging project (STAGING_SUPABASE_*), so a dev
// signed in on staging can read production's numbers without a second login.
//
//   POST { days: 7 | 30 | 90, part: "traffic" }    -> { range, traffic }
//   POST { days, part: "payments", mode }          -> { range, mode, subscriptions, revenue }
//        mode is "live" (the default) or "test"; the reply's mode is the one the key it used belongs to.
//   POST { days }                                  -> both of those in one reply, live money
//   POST { days, part: "dashboard", env }          -> { dashboard }  (admin_dashboard() here, service key)
//   POST { part: "day", day, number, env }         -> { day }  (one puzzle day: admin_day() here, service key)
//   POST { days, part: "event-ingest" }             -> { eventIngest } (event quota, service key)
//
//   Each of traffic / subscriptions / revenue is { ok: true, ... } or { ok: false, error }.
//
// Secrets (supabase secrets set): CLOUDFLARE_API_TOKEN (Account Analytics: Read),
// CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_SITE_TAG (Web Analytics site),
// STAGING_SUPABASE_URL and STAGING_SUPABASE_PUBLISHABLE_KEY (public values),
// plus the existing STRIPE_SECRET_KEY and SITE_ORIGINS. SUPABASE_URL and the keys come from the platform.
// STRIPE_TEST_SECRET_KEY (optional): a read-only Stripe sandbox key for test money, needed once
// STRIPE_SECRET_KEY is live. Never a live key: one stored there is ignored.

import { createClient } from "npm:@supabase/supabase-js@2";
import { serverKey } from "../_shared/billing.ts";
import {
  CLOUDFLARE_QUERY,
  cloudflareVariables,
  type DayRequest,
  nextCursor,
  parseCloudflare,
  parseDayRequest,
  parsePayMode,
  parseRangeDays,
  type PayMode,
  publicKey,
  readPayments,
  settle,
  tokenIssuer,
  type Traffic,
  utcRange,
} from "../_shared/insights.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const CF_TOKEN = Deno.env.get("CLOUDFLARE_API_TOKEN") ?? "";
const CF_ACCOUNT = Deno.env.get("CLOUDFLARE_ACCOUNT_ID") ?? "";
const CF_SITE = Deno.env.get("CLOUDFLARE_SITE_TAG") ?? "";
const STAGING_URL = (Deno.env.get("STAGING_SUPABASE_URL") ?? "").replace(/\/+$/, "");
const STAGING_KEY = Deno.env.get("STAGING_SUPABASE_PUBLISHABLE_KEY") ?? "";
const SITE_ORIGINS = (Deno.env.get("SITE_ORIGINS") ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

/** Stripe pages to read at most (100 each): plenty for now, and a bound on a slow call. */
const MAX_PAGES = 20;

const admin = createClient(SUPABASE_URL, serverKey(Deno.env), {
  auth: { persistSession: false, autoRefreshToken: false },
});

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = SITE_ORIGINS.map((o) => {
    try {
      return new URL(o).origin;
    } catch {
      return "";
    }
  });
  return {
    "Access-Control-Allow-Origin": origin && allowed.includes(origin) ? origin : "null",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/**
 * The project that issued this session (this one, or staging), or null. The
 * issuer is read unverified only to pick where to check: that project's auth
 * server then verifies the token itself.
 */
function issuingProject(token: string): { url: string; key: string } | null {
  const iss = tokenIssuer(token);
  if (iss === `${SUPABASE_URL.replace(/\/+$/, "")}/auth/v1`) return { url: SUPABASE_URL, key: publicKey(Deno.env) };
  if (STAGING_URL && STAGING_KEY && iss === `${STAGING_URL}/auth/v1`) return { url: STAGING_URL, key: STAGING_KEY };
  return null;
}

/** A signed-in dev in the project that issued the token: verified by that project, asked as that player. */
async function checkDev(token: string): Promise<"ok" | "signed-out" | "not-dev"> {
  const project = issuingProject(token);
  if (!project) return "signed-out";
  const asPlayer = createClient(project.url, project.key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: auth, error: authError } = await asPlayer.auth.getUser(token);
  if (authError || !auth.user) return "signed-out";
  const { data, error } = await asPlayer.rpc("is_dev");
  if (error) throw new Error(`is_dev: ${error.message}`);
  return data === true ? "ok" : "not-dev";
}

/** admin_dashboard() in this project, read with the service key (the caller passed checkDev). */
async function dashboard(days: number, env: string) {
  const { data, error } = await admin.rpc("admin_dashboard", { p_days: days, p_env: env });
  if (error) throw new Error(`admin_dashboard: ${error.message}`);
  return data;
}

/** One puzzle day from admin_day() in this project, read the same way. */
async function puzzleDay({ day, number }: DayRequest, env: string) {
  const { data, error } = await admin.rpc("admin_day", { p_day: day, p_number: number, p_env: env });
  if (error) throw new Error(`admin_day: ${error.message}`);
  return data;
}

async function eventIngest() {
  const { data, error } = await admin.rpc("event_ingest_status");
  if (error) throw new Error(`event_ingest_status: ${error.message}`);
  return data;
}

async function traffic(days: number) {
  if (!CF_TOKEN || !CF_ACCOUNT || !CF_SITE) return { ok: false as const, error: "Cloudflare isn't connected yet." };
  const { from, to } = utcRange(days);
  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${CF_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: CLOUDFLARE_QUERY, variables: cloudflareVariables(CF_ACCOUNT, CF_SITE, from, to) }),
  });
  if (!res.ok) throw new Error(`Cloudflare: HTTP ${res.status}`);
  return { ok: true as const, from, to, ...parseCloudflare(await res.json()) };
}

async function stripeList(key: string, path: string): Promise<unknown[]> {
  const all: unknown[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const sep = path.includes("?") ? "&" : "?";
    const url = `https://api.stripe.com/v1/${path}${sep}limit=100${after ? `&starting_after=${encodeURIComponent(after)}` : ""}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
    const body = await res.json();
    if (!res.ok) throw new Error(`Stripe ${path.split("?")[0]}: ${body?.error?.message ?? res.status}`);
    if (Array.isArray(body?.data)) all.push(...body.data);
    after = nextCursor(body);
    if (!after) break;
  }
  return all;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  try {
    const access = await checkDev(token);
    if (access === "signed-out") return json({ error: "Sign in first." }, 401, origin);
    if (access === "not-dev") return json({ error: "Admins only." }, 403, origin);
  } catch (err) {
    console.error("admin-insights:", err);
    return json({ error: "Could not check access." }, 502, origin);
  }

  let days: number | null = null;
  let part = "insights";
  let env = "";
  let mode: PayMode | null = null;
  let asked: DayRequest | null = null;
  try {
    const body = await req.json();
    days = parseRangeDays(body?.days);
    if (["dashboard", "day", "event-ingest", "traffic", "payments"].includes(body?.part)) part = body.part;
    mode = parsePayMode(body?.mode);
    asked = parseDayRequest(body?.day, body?.number);
    if (body?.env === "production" || body?.env === "staging") env = body.env;
  } catch {
    // Falls through to the 400 below.
  }

  if (part === "day") {
    if (!asked || !env) return json({ error: "Bad day or deployment." }, 400, origin);
    try {
      return json({ day: await puzzleDay(asked, env) }, 200, origin);
    } catch (err) {
      console.error("admin-insights:", err);
      return json({ error: "Could not read that day." }, 502, origin);
    }
  }

  if (days === null) return json({ error: "Bad range." }, 400, origin);

  if (part === "event-ingest") {
    try {
      return json({ eventIngest: await eventIngest() }, 200, origin);
    } catch (err) {
      console.error("admin-insights:", err);
      return json({ error: "Could not read usage limits." }, 502, origin);
    }
  }

  if (part === "dashboard") {
    if (!env) return json({ error: "Bad deployment." }, 400, origin);
    try {
      return json({ dashboard: await dashboard(days, env) }, 200, origin);
    } catch (err) {
      console.error("admin-insights:", err);
      return json({ error: "Could not read the dashboard." }, 502, origin);
    }
  }

  if (mode === null) return json({ error: "Bad payment mode." }, 400, origin);
  const { from, to, fromTime } = utcRange(days);
  const [visits, payments] = await Promise.all([
    part === "payments" ? null : settle<Traffic>(() => traffic(days)),
    part === "traffic" ? null : readPayments(mode, fromTime, Deno.env, stripeList),
  ]);
  return json({ range: { days, from, to }, ...(visits && { traffic: visits }), ...payments }, 200, origin);
});
