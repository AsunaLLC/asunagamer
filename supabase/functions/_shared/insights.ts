/**
 * Logic for the `admin-insights` Edge Function: Cloudflare Web Analytics
 * (traffic) and Stripe (subscriptions and revenue) for the admin dashboard.
 * Web APIs only, no Deno globals, so it runs under Deno and under Vitest.
 *
 * Everything here reads untrusted JSON (from Cloudflare and Stripe) and keeps
 * only the numbers and names the dashboard shows.
 */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

/** The dashboard's ranges. */
export const RANGE_DAYS = [7, 30, 90] as const;
export type RangeDays = (typeof RANGE_DAYS)[number];

export function parseRangeDays(v: unknown): RangeDays | null {
  return (RANGE_DAYS as readonly unknown[]).includes(v) ? (v as RangeDays) : null;
}

export interface DayRequest {
  /** The puzzle day's date in Seattle, YYYY-MM-DD. */
  day: string;
  number: number;
}

/** The one day a request asks for, or null. The database refuses a day that hasn't come. */
export function parseDayRequest(day: unknown, number: unknown): DayRequest | null {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null;
  if (typeof number !== "number" || !Number.isInteger(number) || number < 1 || number > 100_000) return null;
  return { day, number };
}

/** UTC dates (YYYY-MM-DD) for the last `days` days, today included. Cloudflare counts by UTC date. */
export function utcRange(days: number, now: Date = new Date()): { from: string; to: string; fromTime: Date } {
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const from = new Date(to.getTime() - (days - 1) * 86_400_000);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10), fromTime: from };
}

// ---------------------------------------------------------------- Cloudflare

/** One query for everything the Traffic section shows. Needs an API token with Account Analytics read. */
export const CLOUDFLARE_QUERY = `
query Insights($account: string!, $site: string!, $from: Date!, $to: Date!) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      daily: rumPageloadEventsAdaptiveGroups(limit: 100, orderBy: [date_ASC], filter: { siteTag: $site, date_geq: $from, date_leq: $to }) {
        count
        sum { visits }
        dimensions { date }
      }
      referrers: rumPageloadEventsAdaptiveGroups(limit: 10, orderBy: [sum_visits_DESC], filter: { siteTag: $site, date_geq: $from, date_leq: $to }) {
        count
        sum { visits }
        dimensions { refererHost }
      }
      countries: rumPageloadEventsAdaptiveGroups(limit: 10, orderBy: [sum_visits_DESC], filter: { siteTag: $site, date_geq: $from, date_leq: $to }) {
        count
        sum { visits }
        dimensions { countryName }
      }
      paths: rumPageloadEventsAdaptiveGroups(limit: 10, orderBy: [count_DESC], filter: { siteTag: $site, date_geq: $from, date_leq: $to }) {
        count
        sum { visits }
        dimensions { requestPath }
      }
      devices: rumPageloadEventsAdaptiveGroups(limit: 5, orderBy: [sum_visits_DESC], filter: { siteTag: $site, date_geq: $from, date_leq: $to }) {
        count
        sum { visits }
        dimensions { deviceType }
      }
    }
  }
}`;

export function cloudflareVariables(account: string, site: string, from: string, to: string) {
  return { account, site, from, to };
}

export interface TrafficRow {
  name: string;
  visits: number;
  pageViews: number;
}

export interface Traffic {
  daily: { day: string; visits: number; pageViews: number }[];
  referrers: TrafficRow[];
  countries: TrafficRow[];
  paths: TrafficRow[];
  devices: TrafficRow[];
}

const TEXT = /^[\p{L}\p{N} .,/_:()&'+-]{0,200}$/u;

function rows(groups: unknown, key: string): TrafficRow[] {
  if (!Array.isArray(groups)) return [];
  return groups.flatMap((g) => {
    if (!isRecord(g) || !isRecord(g.dimensions)) return [];
    const raw = g.dimensions[key];
    const name = typeof raw === "string" && TEXT.test(raw) ? raw : "";
    return [{ name, visits: num(isRecord(g.sum) ? g.sum.visits : 0), pageViews: num(g.count) }];
  });
}

/** Cloudflare's GraphQL reply as the dashboard reads it. Throws on an error reply. */
export function parseCloudflare(reply: unknown): Traffic {
  if (!isRecord(reply)) throw new Error("Cloudflare: bad reply");
  if (Array.isArray(reply.errors) && reply.errors.length > 0) {
    const first = reply.errors[0];
    throw new Error(`Cloudflare: ${isRecord(first) && typeof first.message === "string" ? first.message.slice(0, 200) : "query failed"}`);
  }
  const accounts = isRecord(reply.data) && isRecord(reply.data.viewer) ? reply.data.viewer.accounts : null;
  const account = Array.isArray(accounts) && isRecord(accounts[0]) ? accounts[0] : null;
  if (!account) throw new Error("Cloudflare: account not found");
  const daily = rows(account.daily, "date")
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.name))
    .map((r) => ({ day: r.name, visits: r.visits, pageViews: r.pageViews }));
  return {
    daily,
    referrers: rows(account.referrers, "refererHost"),
    countries: rows(account.countries, "countryName"),
    paths: rows(account.paths, "requestPath"),
    devices: rows(account.devices, "deviceType"),
  };
}

// -------------------------------------------------------------------- Stripe

/** Real money, or the Stripe sandbox's. */
export type PayMode = "live" | "test";

/** The mode a request asks for. Live unless it says test; null for anything else. */
export function parsePayMode(v: unknown): PayMode | null {
  if (v === undefined) return "live";
  return v === "live" || v === "test" ? v : null;
}

/** Which money a Stripe secret key reaches, from its prefix. Null if it isn't a secret or restricted key. */
export function stripeKeyMode(key: string): PayMode | null {
  const match = /^(?:sk|rk)_(live|test)_/.exec(key);
  return match ? (match[1] as PayMode) : null;
}

/**
 * The key for a mode, or null. Live money comes only from the key billing
 * itself uses, so there is never a second live key. Test money has its own
 * key; until production goes live, billing's key is a sandbox one and does.
 */
export function stripeKeyFor(mode: PayMode, env: { get(name: string): string | undefined }): string | null {
  const names = mode === "live" ? ["STRIPE_SECRET_KEY"] : ["STRIPE_TEST_SECRET_KEY", "STRIPE_SECRET_KEY"];
  return names.map((name) => env.get(name) ?? "").find((key) => stripeKeyMode(key) === mode) ?? null;
}

const NO_KEY: Record<PayMode, string> = {
  live: "Live payments aren't on yet.",
  test: "Test payments aren't connected: the server has no Stripe sandbox key.",
};

export type Settled<T> = ({ ok: true } & T) | { ok: false; error: string };

/** A section that failed says so; the others still show. */
export async function settle<T>(work: () => Promise<Settled<T>>): Promise<Settled<T>> {
  try {
    return await work();
  } catch (err) {
    console.error("admin-insights:", err);
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 200) : "Failed" };
  }
}

export interface Payments {
  mode: PayMode;
  /** `live` repeats the mode: a page from before the switch reads it, and takes its absence for test money. */
  subscriptions: Settled<Subscriptions & { live: boolean }>;
  revenue: Settled<Revenue>;
}

/**
 * Subscriptions and revenue in one mode. `list` reads every page of a Stripe
 * list with the given key. Without a key for the mode it says so and asks
 * Stripe nothing: the other mode's numbers are never a stand-in.
 */
export async function readPayments(
  mode: PayMode,
  since: Date,
  env: { get(name: string): string | undefined },
  list: (key: string, path: string) => Promise<unknown[]>,
): Promise<Payments> {
  const key = stripeKeyFor(mode, env);
  if (!key) {
    const none = { ok: false as const, error: NO_KEY[mode] };
    return { mode, subscriptions: none, revenue: none };
  }
  const from = Math.floor(since.getTime() / 1000);
  // Stripe marks every record live or test; check it as well as the key.
  const read = async (path: string) =>
    (await list(key, path)).filter((v) => isRecord(v) && v.livemode === (mode === "live"));
  const [subscriptions, revenue] = await Promise.all([
    settle<Subscriptions & { live: boolean }>(async () => ({ ok: true, live: mode === "live", ...summarizeSubscriptions(await read("subscriptions?status=all"), from) })),
    settle<Revenue>(async () => ({ ok: true, ...summarizeInvoices(await read(`invoices?status=paid&created[gte]=${from}`)) })),
  ]);
  return { mode, subscriptions, revenue };
}

/** Months per billing interval, to turn any price into a monthly amount. */
const PER_MONTH: Record<string, number> = { day: 365 / 12, week: 52 / 12, month: 1, year: 1 / 12 };

/** A subscription item's monthly amount in the currency's minor unit (cents), or null without a recurring price. */
export function monthlyAmount(item: unknown): { cents: number; currency: string } | null {
  if (!isRecord(item) || !isRecord(item.price)) return null;
  const price = item.price;
  const recurring = isRecord(price.recurring) ? price.recurring : null;
  const interval = recurring && typeof recurring.interval === "string" ? recurring.interval : "";
  const every = recurring ? Math.max(1, num(recurring.interval_count) || 1) : 1;
  const perMonth = PER_MONTH[interval];
  const unit = num(price.unit_amount);
  if (perMonth === undefined || typeof price.currency !== "string") return null;
  const quantity = Math.max(1, num(item.quantity) || 1);
  return { cents: (unit * quantity * perMonth) / every, currency: price.currency.toLowerCase() };
}

export interface Subscriptions {
  active: number;
  trialing: number;
  pastDue: number;
  /** Monthly recurring revenue from active subscriptions, before discounts and tax, by currency, in cents. */
  mrr: Record<string, number>;
  /** Active subscriptions whose price couldn't be read: not in the MRR. */
  unpriced: number;
  /** Ended since the start of the range. */
  ended: number;
}

/** `since` is the start of the range, in Unix seconds. */
export function summarizeSubscriptions(subs: readonly unknown[], since: number): Subscriptions {
  const out: Subscriptions = { active: 0, trialing: 0, pastDue: 0, mrr: {}, unpriced: 0, ended: 0 };
  for (const sub of subs) {
    if (!isRecord(sub)) continue;
    if (sub.status === "trialing") out.trialing++;
    else if (sub.status === "past_due" || sub.status === "unpaid") out.pastDue++;
    else if (sub.status === "canceled" && num(sub.ended_at) >= since) out.ended++;
    if (sub.status !== "active") continue;
    out.active++;
    const items = isRecord(sub.items) && Array.isArray(sub.items.data) ? sub.items.data : [];
    const amounts = items.map(monthlyAmount);
    if (amounts.length === 0 || amounts.some((a) => a === null)) {
      out.unpriced++;
      continue;
    }
    for (const a of amounts) if (a) out.mrr[a.currency] = (out.mrr[a.currency] ?? 0) + a.cents;
  }
  for (const c of Object.keys(out.mrr)) out.mrr[c] = Math.round(out.mrr[c]!);
  return out;
}

export interface Revenue {
  /** Paid invoices in the range, by currency, in cents (before refunds). */
  paid: Record<string, number>;
  invoices: number;
  /** Paid per UTC day and currency: currencies are never added together. */
  daily: { day: string; currency: string; cents: number }[];
}

/**
 * Sales abroad arrive here in US dollars. A buyer may pay in pounds or euros,
 * but the invoice stays in the price's currency, and Stripe settles that same
 * amount. Only a price in another currency would add a second one.
 */
export function summarizeInvoices(invoices: readonly unknown[]): Revenue {
  const paid: Record<string, number> = {};
  const daily = new Map<string, Revenue["daily"][number]>();
  let count = 0;
  for (const inv of invoices) {
    if (!isRecord(inv) || inv.status !== "paid" || typeof inv.currency !== "string") continue;
    const cents = num(inv.amount_paid);
    if (cents <= 0) continue;
    count++;
    const currency = inv.currency.toLowerCase();
    paid[currency] = (paid[currency] ?? 0) + cents;
    const at = isRecord(inv.status_transitions) ? num(inv.status_transitions.paid_at) : 0;
    const day = new Date((at || num(inv.created)) * 1000).toISOString().slice(0, 10);
    const row = daily.get(`${day} ${currency}`) ?? { day, currency, cents: 0 };
    row.cents += cents;
    daily.set(`${day} ${currency}`, row);
  }
  return {
    paid,
    invoices: count,
    daily: [...daily].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v),
  };
}

/** Stripe list pages: the next `starting_after`, or null at the end. */
export function nextCursor(page: unknown): string | null {
  if (!isRecord(page) || page.has_more !== true || !Array.isArray(page.data)) return null;
  const last = page.data[page.data.length - 1];
  return isRecord(last) && typeof last.id === "string" ? last.id : null;
}

/** The publishable (or legacy anon) key, for calling the database as the signed-in player. */
export function publicKey(env: { get(name: string): string | undefined }): string {
  const keys = env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (keys) {
    try {
      const parsed: unknown = JSON.parse(keys);
      if (isRecord(parsed)) {
        if (typeof parsed.default === "string" && parsed.default) return parsed.default;
        const first = Object.values(parsed).find((v): v is string => typeof v === "string" && v !== "");
        if (first) return first;
      }
    } catch {
      // Fall through to the legacy key.
    }
  }
  return env.get("SUPABASE_ANON_KEY") ?? "";
}

/**
 * A Supabase session token's `iss` claim, read WITHOUT verifying it: only to
 * pick which project's auth server should verify the token. Null if it isn't
 * a readable JWT.
 */
export function tokenIssuer(token: string): string | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const claims: unknown = JSON.parse(atob(b64));
    return isRecord(claims) && typeof claims.iss === "string" ? claims.iss : null;
  } catch {
    return null;
  }
}
