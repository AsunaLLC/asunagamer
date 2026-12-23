/**
 * The admin dashboard's two reads: `admin_dashboard` in the database (events,
 * accounts, Premium) and the `admin-insights` Edge Function (Cloudflare
 * traffic, Stripe revenue). Both refuse anyone not on the dev list; nothing
 * here grants access. Browser only.
 */
import { type Dashboard, type Deployment, type Insights, parseDashboard, parseInsights, type RangeDays } from "./admin-data";
import { getSupabase } from "./supabase";

/** Thrown when the database or the function says this account isn't an admin. */
export class NotAdminError extends Error {}

export async function fetchDashboard(days: RangeDays, env: Deployment): Promise<Dashboard> {
  const supabase = await getSupabase();
  if (!supabase) throw new Error("Accounts are not available.");
  const { data, error } = await supabase.rpc("admin_dashboard", { p_days: days, p_env: env });
  if (error) {
    if (error.code === "42501") throw new NotAdminError("Admins only.");
    throw new Error(error.message);
  }
  return parseDashboard(data);
}

export async function fetchInsights(days: RangeDays): Promise<Insights> {
  const supabase = await getSupabase();
  if (!supabase) throw new Error("Accounts are not available.");
  const { data, error } = await supabase.functions.invoke("admin-insights", { body: { days } });
  if (error) {
    let message = "Traffic and revenue are unavailable.";
    const { FunctionsHttpError } = await import("@supabase/supabase-js");
    if (error instanceof FunctionsHttpError) {
      if (error.context.status === 403) throw new NotAdminError("Admins only.");
      const reply: unknown = await error.context.json().catch(() => null);
      if (typeof reply === "object" && reply !== null && typeof (reply as { error?: unknown }).error === "string") {
        message = (reply as { error: string }).error;
      }
    }
    throw new Error(message);
  }
  return parseInsights(data);
}
