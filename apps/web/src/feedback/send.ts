import type { FeedbackRow } from "@purrhaps/core";

const TIMEOUT_MS = 15_000;

/**
 * Insert one row into the `feedback` table. supabase-js loads only now, when a
 * player sends, never with the page. A signed-in player's row is tied to their
 * account by the database itself. Never throws: false when it didn't go
 * through (offline, rate limited, or the table isn't there yet).
 */
export async function sendFeedback(row: FeedbackRow): Promise<boolean> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const { getSupabase } = await import("@/lib/supabase");
    const supabase = await getSupabase();
    if (!supabase) return false;
    const { error } = await supabase.from("feedback").insert(row).abortSignal(abort.signal);
    return !error;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
