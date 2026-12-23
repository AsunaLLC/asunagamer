// Traffic (Cloudflare Web Analytics) and revenue (Stripe) for the admin
// dashboard on staging.purrhaps.io. Admins only: the caller's own session must
// pass is_dev() in the database, the same list that gates the dashboard.
//
//   POST { days: 7 | 30 | 90 }  -> { traffic, subscriptions, revenue, range }
//   Each of traffic / subscriptions / revenue is { ok: true, ... } or { ok: false, error }.
//
// Secrets (supabase secrets set): CLOUDFLARE_API_TOKEN (Account Analytics: Read),
// CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_SITE_TAG (Web Analytics site), plus the
// existing STRIPE_SECRET_KEY and SITE_ORIGINS. SUPABASE_URL and the keys come from the platform.

import { createClient } from "npm:@supabase/supabase-js@2";
import { serverKey } from "../_shared/billing.ts";
import {
  CLOUDFLARE_QUERY,
  cloudflareVariables,
  nextCursor,
  parseCloudflare,
  parseRangeDays,
  publicKey,
  summarizeInvoices,
  summarizeSubscriptions,
  utcRange,
} from "../_shared/insights.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const CF_TOKEN = Deno.env.get("CLOUDFLARE_API_TOKEN") ?? "";
const CF_ACCOUNT = Deno.env.get("CLOUDFLARE_ACCOUNT_ID") ?? "";
const CF_SITE = Deno.env.get("CLOUDFLARE_SITE_TAG") ?? "";
const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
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

/** Whether this session's player is a dev, asked of the database as that player. */
async function isDev(token: string): Promise<boolean> {
  const asPlayer = createClient(SUPABASE_URL, publicKey(Deno.env), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await asPlayer.rpc("is_dev");
  if (error) throw new Error(`is_dev: ${error.message}`);
  return data === true;
}

async function traffic(days: number) {
  if (!CF_TOKEN || !CF_ACCOUNT || !CF_SITE) return { ok: false, error: "Cloudflare isn't connected yet." };
  const { from, to } = utcRange(days);
  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${CF_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: CLOUDFLARE_QUERY, variables: cloudflareVariables(CF_ACCOUNT, CF_SITE, from, to) }),
  });
  if (!res.ok) throw new Error(`Cloudflare: HTTP ${res.status}`);
  return { ok: true, from, to, ...parseCloudflare(await res.json()) };
}

async function stripeList(path: string): Promise<unknown[]> {
  const all: unknown[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const sep = path.includes("?") ? "&" : "?";
    const url = `https://api.stripe.com/v1/${path}${sep}limit=100${after ? `&starting_after=${encodeURIComponent(after)}` : ""}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${STRIPE_SECRET_KEY}` } });
    const body = await res.json();
    if (!res.ok) throw new Error(`Stripe ${path.split("?")[0]}: ${body?.error?.message ?? res.status}`);
    if (Array.isArray(body?.data)) all.push(...body.data);
    after = nextCursor(body);
    if (!after) break;
  }
  return all;
}

async function subscriptions() {
  if (!STRIPE_SECRET_KEY) return { ok: false, error: "Stripe isn't connected." };
  const subs = await stripeList("subscriptions?status=all");
  return { ok: true, live: STRIPE_SECRET_KEY.startsWith("sk_live_") || STRIPE_SECRET_KEY.startsWith("rk_live_"), ...summarizeSubscriptions(subs) };
}

async function revenue(days: number) {
  if (!STRIPE_SECRET_KEY) return { ok: false, error: "Stripe isn't connected." };
  const { fromTime } = utcRange(days);
  const since = Math.floor(fromTime.getTime() / 1000);
  const invoices = await stripeList(`invoices?status=paid&created[gte]=${since}`);
  return { ok: true, ...summarizeInvoices(invoices) };
}

/** A section that failed says so; the others still show. */
async function settle<T>(work: () => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await work();
  } catch (err) {
    console.error("admin-insights:", err);
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 200) : "Failed" };
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ error: "Sign in first." }, 401, origin);
  try {
    if (!(await isDev(token))) return json({ error: "Admins only." }, 403, origin);
  } catch (err) {
    console.error("admin-insights:", err);
    return json({ error: "Could not check access." }, 502, origin);
  }

  let days: number | null = null;
  try {
    const body = await req.json();
    days = parseRangeDays(body?.days);
  } catch {
    // Falls through to the 400 below.
  }
  if (days === null) return json({ error: "Bad range." }, 400, origin);

  const [t, s, r] = await Promise.all([settle(() => traffic(days)), settle(subscriptions), settle(() => revenue(days))]);
  const { from, to } = utcRange(days);
  return json({ range: { days, from, to }, traffic: t, subscriptions: s, revenue: r }, 200, origin);
});
