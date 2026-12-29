/**
 * The admin dashboard's reads. Production's numbers come from the
 * `admin-insights` Edge Function in the production project (ADMIN_API_URL):
 * the page lives on staging, whose sign-ins are in the staging project, and
 * the function checks the staging session against staging's dev list before
 * reading production. Staging's own numbers come from `admin_dashboard` in
 * the staging project. Event limits come from the selected project's database.
 * Everything refuses anyone not on the dev list; nothing here grants access.
 * Browser only.
 */
import { dateForPuzzleNumber } from "@purrhaps/core";
import {
  type Dashboard,
  type DayActivity,
  type Deployment,
  type EventIngestStatus,
  parseDashboard,
  parseDayActivity,
  parseEventIngestStatus,
  parsePayments,
  parseTraffic,
  type Payments,
  type PayMode,
  type RangeDays,
  type SiteTraffic,
} from "./admin-data";
import { ADMIN_API_URL } from "./config";
import { getSupabase } from "./supabase";

/** Thrown when the database or the function says this account isn't an admin. */
export class NotAdminError extends Error {}

async function client() {
  const supabase = await getSupabase();
  if (!supabase) throw new Error("Accounts are not available.");
  return supabase;
}

/** POST to an Edge Function as the signed-in player: production's admin API, or this project's own. */
async function callInsights(body: Record<string, unknown>, fallback: string): Promise<unknown> {
  const supabase = await client();
  if (!ADMIN_API_URL) {
    const { data, error } = await supabase.functions.invoke("admin-insights", { body });
    if (!error) return data;
    const { FunctionsHttpError } = await import("@supabase/supabase-js");
    if (error instanceof FunctionsHttpError) await raise(error.context as Response, fallback);
    throw new Error(fallback);
  }
  const { data: auth } = await supabase.auth.getSession();
  const token = auth.session?.access_token;
  if (!token) throw new NotAdminError("Sign in first.");
  const res = await fetch(ADMIN_API_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) await raise(res, fallback);
  return res.json();
}

async function raise(res: Response, fallback: string): Promise<never> {
  if (res.status === 401 || res.status === 403) throw new NotAdminError("Admins only.");
  const reply: unknown = await res.json().catch(() => null);
  const message =
    typeof reply === "object" && reply !== null && typeof (reply as { error?: unknown }).error === "string"
      ? (reply as { error: string }).error
      : fallback;
  throw new Error(message);
}

export async function fetchDashboard(days: RangeDays, env: Deployment): Promise<Dashboard> {
  if (ADMIN_API_URL && env === "production") {
    const reply = await callInsights({ days, part: "dashboard", env }, "Could not load the dashboard.");
    const dashboard = typeof reply === "object" && reply !== null ? (reply as { dashboard?: unknown }).dashboard : null;
    return parseDashboard(dashboard);
  }
  const supabase = await client();
  const { data, error } = await supabase.rpc("admin_dashboard", { p_days: days, p_env: env });
  if (error) {
    if (error.code === "42501") throw new NotAdminError("Admins only.");
    throw new Error(error.message);
  }
  return parseDashboard(data);
}

/** One puzzle day and the day before it, from the same place as the dashboard's other numbers. */
export async function fetchDayActivity(number: number, env: Deployment): Promise<DayActivity> {
  const day = dateForPuzzleNumber(number);
  if (ADMIN_API_URL && env === "production") {
    const reply = await callInsights({ part: "day", day, number, env }, "Could not load this day.");
    return parseDayActivity(typeof reply === "object" && reply !== null ? (reply as { day?: unknown }).day : null, number, env);
  }
  const supabase = await client();
  const { data, error } = await supabase.rpc("admin_day", { p_day: day, p_number: number, p_env: env });
  if (error) {
    if (error.code === "42501") throw new NotAdminError("Admins only.");
    throw new Error(error.message);
  }
  return parseDayActivity(data, number, env);
}

export async function fetchEventIngestStatus(env: Deployment): Promise<EventIngestStatus> {
  if (ADMIN_API_URL && env === "production") {
    const reply = await callInsights({ days: 7, part: "event-ingest" }, "Could not load usage limits.");
    const status = typeof reply === "object" && reply !== null ? (reply as { eventIngest?: unknown }).eventIngest : null;
    return parseEventIngestStatus(status);
  }
  const supabase = await client();
  const { data, error } = await supabase.rpc("event_ingest_status");
  if (error) {
    if (error.code === "42501") throw new NotAdminError("Admins only.");
    throw new Error(error.message);
  }
  return parseEventIngestStatus(data);
}

export async function fetchTraffic(days: RangeDays): Promise<SiteTraffic> {
  return parseTraffic(await callInsights({ days, part: "traffic" }, "Traffic is unavailable."));
}

/** Production's Stripe numbers in one mode. The server picks the key and says which mode it read. */
export async function fetchPayments(days: RangeDays, mode: PayMode): Promise<Payments> {
  return parsePayments(await callInsights({ days, part: "payments", mode }, "Payments are unavailable."), mode);
}
