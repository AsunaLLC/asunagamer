import type { SupabaseClient } from "@supabase/supabase-js";
import { ACCOUNTS_ENABLED, BASE_PATH, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

let client: Promise<SupabaseClient> | null = null;

/**
 * The browser's Supabase client, or null when accounts are not configured.
 * Browser-only: call it from effects and event handlers, never during render.
 *
 * supabase-js is loaded on first use, so it stays off every page's critical
 * path (it is about a third of the landing page's JavaScript).
 *
 * PKCE with detectSessionInUrl: after a Google, Apple or email redirect the client
 * finishes the sign-in itself from the `?code=` on /auth/callback/.
 */
export function getSupabase(): Promise<SupabaseClient | null> {
  if (!ACCOUNTS_ENABLED || typeof window === "undefined") return Promise.resolve(null);
  client ??= import("@supabase/supabase-js").then(
    ({ createClient }) =>
      createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
      }),
    (err: unknown) => {
      // A failed chunk download shouldn't stick: the next call tries again.
      client = null;
      throw err;
    },
  );
  return client;
}

/** The signed-in player's access token (refreshed if it has expired), or null for guests. */
export async function accessToken(): Promise<string | null> {
  const supabase = await getSupabase();
  if (!supabase) return null;
  return (await supabase.auth.getSession()).data.session?.access_token ?? null;
}

/** supabase-js's default storage key (`sb-<project ref>-auth-token`), also the prefix of its PKCE verifier. */
function storageKey(): string {
  try {
    return `sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
  } catch {
    return "";
  }
}

/**
 * Signed-in players (a stored session) and sign-in redirects start loading the
 * client as soon as the app's JavaScript runs, so their account and Premium
 * checks are not held up by the lazy load.
 */
function preloadIfNeeded(): void {
  if (!ACCOUNTS_ENABLED || typeof window === "undefined") return;
  try {
    const key = storageKey();
    const stored = key !== "" && Object.keys(window.localStorage).some((k) => k.startsWith(key));
    if (stored || window.location.pathname.startsWith(`${BASE_PATH}/auth/callback`)) void getSupabase().catch(() => {});
  } catch {
    // Storage blocked: the first real use loads it.
  }
}

preloadIfNeeded();
