/**
 * Staging only: sign in with the Cloudflare Access login that already guards
 * staging.purrhaps.io, so devs don't sign in twice. Access attaches its login
 * token to every request it lets through; staging's one worker route,
 * /api/access-token (functions/api/access-token.ts), hands it back to the page. The
 * access-session Edge Function verifies it and, if that email already has an
 * account, answers with a one-time sign-in hash.
 *
 * Signing out turns it off on this device until the next manual sign-in, so
 * "Sign out" still means signed out. Browser only; never throws.
 */
import { BASE_PATH } from "./config";
import { getSupabase } from "./supabase";

const OFF_KEY = "dg:access-sso:off";

async function accessToken(): Promise<string | null> {
  const res = await fetch(`${BASE_PATH}/api/access-token`, { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) return null;
  const body: unknown = await res.json().catch(() => null);
  const token = typeof body === "object" && body !== null ? (body as { token?: unknown }).token : null;
  return typeof token === "string" && token.length < 8192 ? token : null;
}

/** After an explicit sign-out: don't sign straight back in. */
export function pauseAccessSignIn() {
  try {
    localStorage.setItem(OFF_KEY, "1");
  } catch {
    // Storage blocked: at worst the next page load signs in again.
  }
}

/** After a manual sign-in: automatic sign-in may run again later. */
export function resumeAccessSignIn() {
  try {
    localStorage.removeItem(OFF_KEY);
  } catch {
    // Nothing to undo.
  }
}

export async function trySignInWithAccess(): Promise<void> {
  try {
    if (localStorage.getItem(OFF_KEY)) return;
    const token = await accessToken();
    if (!token) return;
    const supabase = await getSupabase();
    if (!supabase) return;
    const { data, error } = await supabase.functions.invoke("access-session", { body: { token } });
    const tokenHash = typeof data === "object" && data !== null ? (data as { tokenHash?: unknown }).tokenHash : null;
    if (error || typeof tokenHash !== "string") return;
    await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  } catch (err) {
    console.warn("Access sign-in:", err);
  }
}
