/**
 * The admin dashboard's data, checked as it arrives from the database
 * (`admin_dashboard`) and the `admin-insights` Edge Function. DOM-free, so it
 * can be unit tested. A reply that doesn't have the expected shape throws:
 * the dashboard shows an error rather than wrong numbers.
 */

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];
export type Deployment = "production" | "staging";

type Json = Record<string, unknown>;

function obj(v: unknown, at: string): Json {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`Unexpected reply at ${at}`);
  return v as Json;
}

function arr(v: unknown, at: string): unknown[] {
  if (!Array.isArray(v)) throw new Error(`Unexpected reply at ${at}`);
  return v;
}

/** A count or other number; null (no data, like a percentile of nothing) stays null. */
function n(v: unknown, at: string): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  throw new Error(`Unexpected number at ${at}`);
}

function nOrNull(v: unknown, at: string): number | null {
  return v === null || v === undefined ? null : n(v, at);
}

function s(v: unknown, at: string, max = 300): string {
  if (typeof v !== "string") throw new Error(`Unexpected text at ${at}`);
  return v.slice(0, max);
}

function sOrNull(v: unknown, at: string): string | null {
  return v === null || v === undefined ? null : s(v, at);
}

function day(v: unknown, at: string): string {
  const d = s(v, at);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`Unexpected day at ${at}`);
  return d;
}

// ------------------------------------------------------------- the database

export interface Kpi {
  current: number;
  previous: number;
}

export interface DayRow {
  day: string;
  visits: number;
  newVisits: number;
  loads: number;
  starts: number;
  finishes: number;
  dayCompletes: number;
  shares: number;
  errors: number;
  checkoutStarts: number;
  signups: number;
  loadP50: number | null;
  loadP95: number | null;
}

export interface GameRow {
  gameId: string;
  mode: "daily" | "spin";
  loads: number;
  starts: number;
  finishes: number;
  wins: number;
  perfects: number;
  avgScore: number | null;
  loadP50: number | null;
  loadP95: number | null;
  errors: number;
  feedback: number;
  cutVotes: number;
}

export interface Dashboard {
  range: { days: number; env: Deployment; from: string; to: string; generatedAt: string };
  kpis: Record<"visits" | "finishes" | "dayCompletes" | "shares" | "errors" | "checkoutStarts" | "signups", Kpi>;
  accounts: { total: number; premiumActive: number; premiumPastDue: number; premiumEnded: number };
  daily: DayRow[];
  funnel: { loads: number; starts: number; finishes: number; dayCompletes: number };
  streaks: { bucket: string; visits: number }[];
  games: GameRow[];
  traffic: { referrers: { host: string; visits: number }[]; pages: { page: string; visits: number }[]; standalone: number };
  health: {
    byKind: { kind: string; count: number }[];
    top: { kind: string; message: string; gameId: string | null; count: number; lastSeen: string }[];
  };
}

export interface EventIngestStatus {
  hourLimit: number;
  dayLimit: number;
  hourKept: number;
  dayKept: number;
  rejectedTotal: number;
  lastRejectedAt: string | null;
  lastRejectedReason: "hour limit" | "day limit" | null;
  storage?: {
    limit: number;
    bytes: number;
    full: boolean;
    rejectedTotal: number;
    lastRejectedAt: string | null;
    reason: "storage limit" | null;
  };
}

export function parseEventIngestStatus(raw: unknown): EventIngestStatus {
  const r = obj(raw, "event ingest");
  const reason = sOrNull(r.lastRejectedReason, "lastRejectedReason");
  if (reason !== null && reason !== "hour limit" && reason !== "day limit") throw new Error("Unexpected event quota reason");
  const storageReason = sOrNull(r.storageReason, "storageReason");
  if (storageReason !== null && storageReason !== "storage limit") throw new Error("Unexpected event storage reason");
  if (r.storageLimit !== undefined && typeof r.storageFull !== "boolean") throw new Error("Unexpected event storage flag");
  const storage: EventIngestStatus["storage"] = r.storageLimit === undefined ? undefined : {
    limit: n(r.storageLimit, "storageLimit"),
    bytes: n(r.storageBytes, "storageBytes"),
    full: r.storageFull === true,
    rejectedTotal: n(r.storageRejectedTotal, "storageRejectedTotal"),
    lastRejectedAt: sOrNull(r.storageLastRejectedAt, "storageLastRejectedAt"),
    reason: storageReason,
  };
  return {
    hourLimit: n(r.hourLimit, "hourLimit"),
    dayLimit: n(r.dayLimit, "dayLimit"),
    hourKept: n(r.hourKept, "hourKept"),
    dayKept: n(r.dayKept, "dayKept"),
    rejectedTotal: n(r.rejectedTotal, "rejectedTotal"),
    lastRejectedAt: sOrNull(r.lastRejectedAt, "lastRejectedAt"),
    lastRejectedReason: reason,
    ...(storage ? { storage } : {}),
  };
}

const KPI_KEYS = ["visits", "finishes", "dayCompletes", "shares", "errors", "checkoutStarts", "signups"] as const;

export function parseDashboard(raw: unknown): Dashboard {
  const r = obj(raw, "dashboard");
  const range = obj(r.range, "range");
  const env = s(range.env, "range.env");
  if (env !== "production" && env !== "staging") throw new Error("Unexpected deployment");
  const kpisRaw = obj(r.kpis, "kpis");
  const kpis = Object.fromEntries(
    KPI_KEYS.map((k) => {
      const kpi = obj(kpisRaw[k], `kpis.${k}`);
      return [k, { current: n(kpi.current, `kpis.${k}`), previous: n(kpi.previous, `kpis.${k}`) }];
    }),
  ) as Dashboard["kpis"];
  const accounts = obj(r.accounts, "accounts");
  const funnel = obj(r.funnel, "funnel");
  const traffic = obj(r.traffic, "traffic");
  const health = obj(r.health, "health");
  return {
    range: {
      days: n(range.days, "range.days"),
      env,
      from: day(range.from, "range.from"),
      to: day(range.to, "range.to"),
      generatedAt: s(range.generatedAt, "range.generatedAt"),
    },
    kpis,
    accounts: {
      total: n(accounts.total, "accounts.total"),
      premiumActive: n(accounts.premiumActive, "accounts.premiumActive"),
      premiumPastDue: n(accounts.premiumPastDue, "accounts.premiumPastDue"),
      premiumEnded: n(accounts.premiumEnded, "accounts.premiumEnded"),
    },
    daily: arr(r.daily, "daily").map((v, i) => {
      const d = obj(v, `daily.${i}`);
      const at = `daily.${i}`;
      return {
        day: day(d.day, at),
        visits: n(d.visits, at),
        newVisits: n(d.newVisits, at),
        loads: n(d.loads, at),
        starts: n(d.starts, at),
        finishes: n(d.finishes, at),
        dayCompletes: n(d.dayCompletes, at),
        shares: n(d.shares, at),
        errors: n(d.errors, at),
        checkoutStarts: n(d.checkoutStarts, at),
        signups: n(d.signups, at),
        loadP50: nOrNull(d.loadP50, at),
        loadP95: nOrNull(d.loadP95, at),
      };
    }),
    funnel: {
      loads: n(funnel.loads, "funnel"),
      starts: n(funnel.starts, "funnel"),
      finishes: n(funnel.finishes, "funnel"),
      dayCompletes: n(funnel.dayCompletes, "funnel"),
    },
    streaks: arr(r.streaks, "streaks").map((v, i) => {
      const b = obj(v, `streaks.${i}`);
      return { bucket: s(b.bucket, "streaks", 10), visits: n(b.visits, "streaks") };
    }),
    games: arr(r.games, "games").map((v, i) => {
      const g = obj(v, `games.${i}`);
      const at = `games.${i}`;
      const mode = s(g.mode, at);
      if (mode !== "daily" && mode !== "spin") throw new Error(`Unexpected mode at ${at}`);
      return {
        gameId: s(g.gameId, at, 64),
        mode,
        loads: n(g.loads, at),
        starts: n(g.starts, at),
        finishes: n(g.finishes, at),
        wins: n(g.wins, at),
        perfects: n(g.perfects, at),
        avgScore: nOrNull(g.avgScore, at),
        loadP50: nOrNull(g.loadP50, at),
        loadP95: nOrNull(g.loadP95, at),
        errors: n(g.errors, at),
        feedback: n(g.feedback, at),
        cutVotes: n(g.cutVotes, at),
      };
    }),
    traffic: {
      referrers: arr(traffic.referrers, "referrers").map((v) => {
        const x = obj(v, "referrers");
        return { host: s(x.host, "referrers", 100), visits: n(x.visits, "referrers") };
      }),
      pages: arr(traffic.pages, "pages").map((v) => {
        const x = obj(v, "pages");
        return { page: s(x.page, "pages", 20), visits: n(x.visits, "pages") };
      }),
      standalone: n(traffic.standalone, "standalone"),
    },
    health: {
      byKind: arr(health.byKind, "byKind").map((v) => {
        const x = obj(v, "byKind");
        return { kind: s(x.kind, "byKind", 20), count: n(x.count, "byKind") };
      }),
      top: arr(health.top, "top").map((v) => {
        const x = obj(v, "top");
        return {
          kind: s(x.kind, "top", 20),
          message: s(x.message, "top", 200),
          gameId: sOrNull(x.gameId, "top"),
          count: n(x.count, "top"),
          lastSeen: s(x.lastSeen, "top", 40),
        };
      }),
    },
  };
}

export interface PuzzleCounts {
  loads: number;
  starts: number;
  finishes: number;
  wins: number;
  avgScore: number | null;
}

export interface DayCounts {
  /** By puzzle id; a puzzle nobody opened isn't in it. */
  puzzles: Map<string, PuzzleCounts>;
  /** Page opens anywhere on the site. */
  visits: number;
  dayCompletes: number;
  shares: number;
  randomLoads: number;
  randomFinishes: number;
}

export interface DayActivity {
  number: number;
  env: Deployment;
  /** When the counts were read. */
  now: string;
  /** The day is still going: `previous` stops at the same time of day. */
  today: boolean;
  /** Null once the day's events have been deleted (90 days). */
  current: DayCounts | null;
  previous: DayCounts | null;
}

function dayCounts(v: unknown, at: string): DayCounts | null {
  if (v === null) return null;
  const c = obj(v, at);
  return {
    puzzles: new Map(
      arr(c.puzzles, at).map((p) => {
        const x = obj(p, at);
        const counts = { loads: n(x.loads, at), starts: n(x.starts, at), finishes: n(x.finishes, at), wins: n(x.wins, at), avgScore: nOrNull(x.avgScore, at) };
        return [s(x.puzzleId, at), counts];
      }),
    ),
    visits: n(c.visits, at),
    dayCompletes: n(c.dayCompletes, at),
    shares: n(c.shares, at),
    randomLoads: n(c.randomLoads, at),
    randomFinishes: n(c.randomFinishes, at),
  };
}

/** `admin_day`'s reply. One for another day or deployment is refused, not shown. */
export function parseDayActivity(raw: unknown, number: number, env: Deployment): DayActivity {
  const r = obj(raw, "day");
  if (r.number !== number || r.env !== env || typeof r.today !== "boolean") throw new Error("Unexpected reply for this day");
  return {
    number,
    env,
    now: s(r.now, "day.now"),
    today: r.today,
    current: dayCounts(r.current, "day.current"),
    previous: dayCounts(r.previous, "day.previous"),
  };
}

// ------------------------------------------------------- the Edge Function

export type Section<T> = ({ ok: true } & T) | { ok: false; error: string };

export interface TrafficRow {
  name: string;
  visits: number;
  pageViews: number;
}

/** Real money, or the Stripe sandbox's. */
export type PayMode = "live" | "test";

interface UtcRange {
  days: number;
  from: string;
  to: string;
}

export interface SiteTraffic {
  range: UtcRange;
  traffic: Section<{
    daily: { day: string; visits: number; pageViews: number }[];
    referrers: TrafficRow[];
    countries: TrafficRow[];
    paths: TrafficRow[];
    devices: TrafficRow[];
  }>;
}

export interface Payments {
  range: UtcRange;
  mode: PayMode;
  subscriptions: Section<{ active: number; trialing: number; pastDue: number; mrr: Record<string, number>; unpriced: number; ended: number }>;
  revenue: Section<{ paid: Record<string, number>; invoices: number; daily: { day: string; currency: string; cents: number }[] }>;
}

function section<T>(v: unknown, at: string, read: (x: Json) => T): Section<T> {
  const x = obj(v, at);
  if (x.ok === false) return { ok: false, error: s(x.error ?? "Unavailable", at, 200) };
  if (x.ok !== true) throw new Error(`Unexpected reply at ${at}`);
  return { ok: true, ...read(x) };
}

function currencyCode(v: unknown, at: string): string {
  if (typeof v !== "string" || !/^[a-z]{3}$/.test(v)) throw new Error(`Unexpected currency at ${at}`);
  return v;
}

function money(v: unknown, at: string): Record<string, number> {
  const m = obj(v, at);
  const out: Record<string, number> = {};
  for (const [currency, cents] of Object.entries(m)) {
    out[currencyCode(currency, at)] = n(cents, at);
  }
  return out;
}

function trafficRows(v: unknown, at: string): TrafficRow[] {
  return arr(v, at).map((r) => {
    const x = obj(r, at);
    return { name: s(x.name, at, 200), visits: n(x.visits, at), pageViews: n(x.pageViews, at) };
  });
}

function utcRange(v: unknown): UtcRange {
  const range = obj(v, "range");
  return { days: n(range.days, "range"), from: day(range.from, "range"), to: day(range.to, "range") };
}

export function parseTraffic(raw: unknown): SiteTraffic {
  const r = obj(raw, "traffic");
  return {
    range: utcRange(r.range),
    traffic: section(r.traffic, "traffic", (x) => ({
      daily: arr(x.daily, "traffic.daily").map((v) => {
        const d = obj(v, "traffic.daily");
        return { day: day(d.day, "traffic.daily"), visits: n(d.visits, "traffic.daily"), pageViews: n(d.pageViews, "traffic.daily") };
      }),
      referrers: trafficRows(x.referrers, "traffic.referrers"),
      countries: trafficRows(x.countries, "traffic.countries"),
      paths: trafficRows(x.paths, "traffic.paths"),
      devices: trafficRows(x.devices, "traffic.devices"),
    })),
  };
}

/** Payments in the mode asked for. A reply that doesn't say it is that mode is refused, not shown. */
export function parsePayments(raw: unknown, asked: PayMode): Payments {
  const r = obj(raw, "payments");
  if (r.mode !== asked) throw new Error(`The server didn't confirm these are ${asked} payments, so they aren't shown.`);
  return {
    range: utcRange(r.range),
    mode: asked,
    subscriptions: section(r.subscriptions, "subscriptions", (x) => ({
      active: n(x.active, "subscriptions"),
      trialing: n(x.trialing, "subscriptions"),
      pastDue: n(x.pastDue, "subscriptions"),
      mrr: money(x.mrr, "subscriptions.mrr"),
      unpriced: n(x.unpriced, "subscriptions"),
      ended: n(x.ended, "subscriptions"),
    })),
    revenue: section(r.revenue, "revenue", (x) => ({
      paid: money(x.paid, "revenue.paid"),
      invoices: n(x.invoices, "revenue"),
      daily: arr(x.daily, "revenue.daily").map((v) => {
        const d = obj(v, "revenue.daily");
        return {
          day: day(d.day, "revenue.daily"),
          currency: currencyCode(d.currency, "revenue.daily"),
          cents: n(d.cents, "revenue.daily"),
        };
      }),
    })),
  };
}

// ------------------------------------------------------------- helpers

/** Change vs the previous period, as a whole percent; null when there was nothing before. */
export function change(kpi: Kpi): number | null {
  if (kpi.previous === 0) return null;
  return Math.round(((kpi.current - kpi.previous) / kpi.previous) * 100);
}

/** a / b as a whole percent, or null when b is 0. */
export function percent(a: number, b: number): number | null {
  return b > 0 ? Math.round((a / b) * 100) : null;
}

/** A clean axis top and its ticks (0 included), about `count` steps. */
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const whole = step < 1 ? 1 : step;
  const ticks: number[] = [];
  for (let t = 0; t <= max + whole * 0.0001 || ticks.length < 2; t += whole) ticks.push(Math.round(t));
  if (ticks[ticks.length - 1]! < max) ticks.push(ticks[ticks.length - 1]! + whole);
  return ticks;
}

/** 1,234 or 12K on an axis. */
export function compact(value: number): string {
  if (Math.abs(value) < 10_000) return value.toLocaleString("en-US");
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

/** An amount in the currency's smallest unit: cents, or whole yen, which has none. */
export function formatMoney(cents: number, currency: string): string {
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() });
  return format.format(cents / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
}

/** Every currency's amount, "$12.00" or "$12.00 + €3.00"; "$0.00" for none. */
export function formatMoneyMap(amounts: Record<string, number>): string {
  const entries = Object.entries(amounts);
  if (entries.length === 0) return formatMoney(0, "usd");
  return entries.map(([c, v]) => formatMoney(v, c)).join(" + ");
}

/** "Dec 22" for a YYYY-MM-DD day. */
export function shortDay(d: string): string {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, dd!)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** Each day in [from, to], so a series with gaps still has a point per day. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let t = start; t <= end && out.length < 400; t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

export interface GameFlag {
  label: string;
  why: string;
}

/** What to look at for one game, from enough plays to mean something. */
export function gameFlags(g: GameRow): GameFlag[] {
  const flags: GameFlag[] = [];
  const winRate = percent(g.wins, g.finishes);
  if (g.finishes >= 10 && winRate !== null && winRate < 30) flags.push({ label: "Hard", why: `${winRate}% of finishes are wins` });
  if (g.finishes >= 10 && winRate !== null && winRate > 97) flags.push({ label: "Easy", why: `${winRate}% of finishes are wins` });
  const errorRate = percent(g.errors, g.loads);
  if (g.loads >= 10 && errorRate !== null && errorRate >= 5) flags.push({ label: "Errors", why: `${errorRate}% of loads had an error` });
  if (g.loadP95 !== null && g.loadP95 > 3000) flags.push({ label: "Slow", why: `slowest 5% load in over ${Math.round(g.loadP95 / 100) / 10}s` });
  if (g.cutVotes > 0) flags.push({ label: "Cut votes", why: `${g.cutVotes} playtest ${g.cutVotes === 1 ? "vote" : "votes"} to cut` });
  return flags;
}
