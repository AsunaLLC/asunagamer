import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ACCOUNTS_ENABLED, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

let client: SupabaseClient | null = null;

/**
 * The browser's Supabase client, or null when accounts are not configured.
 * Browser-only: call it from effects and event handlers, never during render.
 *
 * PKCE with detectSessionInUrl: after a Google, Apple or email redirect the client
 * finishes the sign-in itself from the `?code=` on /auth/callback/.
 */
export function getSupabase(): SupabaseClient | null {
  if (!ACCOUNTS_ENABLED || typeof window === "undefined") return null;
  client ??= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
  });
  return client;
}
