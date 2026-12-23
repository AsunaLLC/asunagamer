import type { Session } from "@supabase/supabase-js";
import { useEffect, useState, useSyncExternalStore } from "react";
import { authErrorMessage, sendCodeError } from "./authErrors";
import { cancelSubscriptions } from "./billing";
import { ACCOUNTS_ENABLED, BASE_PATH, IS_STAGING, PREMIUM_ENABLED, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";
import { getResultStore } from "./storage";
import { flushEvents, track, trackError } from "./events";
import { getSupabase } from "./supabase";
import { notifyResultsChanged, syncResults } from "./sync";

/**
 * Who is playing: a guest (results on this device only) or a signed-in
 * player (results synced to their account). Accounts are optional; with no
 * Supabase config the state is always "disabled" and the UI hides sign-in.
 */
export type AccountState =
  | { status: "disabled" }
  | { status: "loading" }
  | { status: "guest" }
  | { status: "signed-in"; email: string | null };

export type OAuthProvider = "google" | "apple";

const RETURN_KEY = "dg:auth:return";

let state: AccountState = ACCOUNTS_ENABLED ? { status: "loading" } : { status: "disabled" };
const listeners = new Set<() => void>();
let started = false;

function setState(next: AccountState) {
  state = next;
  for (const l of listeners) l();
}

function fromSession(session: Session | null): AccountState {
  return session ? { status: "signed-in", email: session.user.email ?? null } : { status: "guest" };
}

/**
 * Start following the sign-in state (and syncing when signed in). Idempotent;
 * `usePlayer` calls it so every page that shows results stays in step.
 */
export function startAccount() {
  if (started) return;
  started = true;
  void getSupabase().then(
    (supabase) => {
      if (!supabase) return;
      supabase.auth.onAuthStateChange((event, session) => {
        setState(fromSession(session));
        // Staging: a dev already signed in to Cloudflare Access is signed in here
        // too (lib/access-sso.ts), deferred like the sync below. Sign-out pauses
        // that; any sign-in while paused was a manual one, so it un-pauses.
        if (IS_STAGING && event === "SIGNED_IN") {
          void import("./access-sso").then((m) => m.resumeAccessSignIn());
        }
        if (IS_STAGING && event === "INITIAL_SESSION" && !session) {
          setTimeout(() => {
            void import("./access-sso").then((m) => m.trySignInWithAccess());
          }, 0);
        }
        // Sync on page load and right after signing in. Supabase calls must not
        // run inside this callback (they would wait on the lock it holds), so defer.
        if (session && (event === "INITIAL_SESSION" || event === "SIGNED_IN")) {
          setTimeout(() => {
            syncResults().catch((err: unknown) => console.warn(err));
          }, 0);
        }
      });
    },
    (err: unknown) => {
      // The client didn't load (offline?): the next subscriber tries again.
      started = false;
      console.warn(err);
    },
  );
}

function subscribe(listener: () => void) {
  startAccount();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const serverState: AccountState = state;

export function useAccount(): AccountState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => serverState,
  );
}

async function requireClient() {
  const supabase = await getSupabase();
  if (!supabase) throw new Error("Accounts are not available.");
  return supabase;
}

function callbackUrl(): string {
  return `${window.location.origin}${BASE_PATH}/auth/callback/`;
}

/** Where to go after the sign-in redirect. Only same-site paths are honoured. */
export function takeReturnPath(): string {
  const home = `${BASE_PATH}/`;
  let saved: string | null = null;
  try {
    saved = window.sessionStorage.getItem(RETURN_KEY);
    window.sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // sessionStorage unavailable: go home.
  }
  if (!saved || !saved.startsWith(home) || saved.startsWith("//") || saved.includes("/auth/callback")) return home;
  return saved;
}

const OAUTH_PROVIDERS: readonly OAuthProvider[] = ["google", "apple"];
let enabledProviders: Promise<OAuthProvider[]> | null = null;
/** The answer once it is in, so a dialog opened later draws its buttons from the first paint. */
let knownProviders: OAuthProvider[] | null = null;
/** How many provider buttons the last successful check found, so sign-in can hold their room while it checks. */
const PROVIDER_COUNT_KEY = "dg:auth-providers";

function rememberProviderCount(count: number) {
  try {
    window.localStorage.setItem(PROVIDER_COUNT_KEY, String(count));
  } catch {
    // Storage blocked: the next visit holds the default room.
  }
}

/** Provider buttons to hold room for while the check runs: the last count seen, else one (Google). */
export function expectedProviderCount(): number {
  try {
    const n = Number(window.localStorage.getItem(PROVIDER_COUNT_KEY) ?? "1");
    return Number.isInteger(n) && n >= 0 && n <= OAUTH_PROVIDERS.length ? n : 1;
  } catch {
    return 1;
  }
}

/**
 * The sign-in providers switched on in Supabase, read from its public
 * settings, so a provider's button appears once it is configured there
 * (no redeploy) and never shows up broken. Empty if the check fails.
 */
export function loadEnabledProviders(): Promise<OAuthProvider[]> {
  enabledProviders ??= (async () => {
    if (!ACCOUNTS_ENABLED) return [];
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      });
      if (!res.ok) return [];
      const json: unknown = await res.json();
      const external =
        typeof json === "object" && json !== null ? (json as { external?: unknown }).external : undefined;
      if (typeof external !== "object" || external === null) return [];
      const found = OAUTH_PROVIDERS.filter((p) => (external as Record<string, unknown>)[p] === true);
      rememberProviderCount(found.length);
      return found;
    } catch {
      return [];
    }
  })().then((found) => (knownProviders = found));
  return enabledProviders;
}

/** `null` until the check above finishes. */
export function useEnabledProviders(): OAuthProvider[] | null {
  const [providers, setProviders] = useState<OAuthProvider[] | null>(() => knownProviders);
  useEffect(() => {
    let live = true;
    void loadEnabledProviders().then((p) => {
      if (live) setProviders(p);
    });
    return () => {
      live = false;
    };
  }, []);
  return providers;
}

export async function signInWithProvider(provider: OAuthProvider): Promise<void> {
  const supabase = await requireClient();
  try {
    window.sessionStorage.setItem(RETURN_KEY, window.location.pathname + window.location.search);
  } catch {
    // Not fatal: the callback falls back to the home page.
  }
  track({ name: "sign_in_start", props: { provider } });
  flushEvents();
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    // Let players with several Google accounts pick one instead of silently reusing the last.
    options: { redirectTo: callbackUrl(), queryParams: provider === "google" ? { prompt: "select_account" } : undefined },
  });
  if (error) {
    trackError("sign_in", error.message);
    throw new Error(authErrorMessage(error));
  }
}

/**
 * Email a sign-in code ({{ .Token }} in the Supabase templates). Creates the
 * account on first use. The email's link still works as a fallback in this
 * browser: Supabase completes PKCE on the callback page. Throws a
 * `SendCodeError`; `google` lets its message offer Google instead.
 */
export async function sendSignInEmail(
  email: string,
  { captchaToken, google }: { captchaToken?: string; google: boolean },
): Promise<void> {
  const supabase = await requireClient();
  track({ name: "sign_in_start", props: { provider: "email" } });
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: callbackUrl(), captchaToken },
  });
  if (error) {
    trackError("sign_in", error.message);
    throw sendCodeError(error, google);
  }
}

/** Sign in with the code from that email. Works on any device, unlike the link. */
export async function verifyEmailCode(email: string, code: string): Promise<void> {
  const supabase = await requireClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) {
    trackError("sign_in", error.message);
    throw new Error(authErrorMessage(error));
  }
  track({ name: "sign_in", props: { provider: "email" } });
}

/**
 * Sign out and forget this device's results: they live in the account now,
 * and a shared device should not keep showing them. One last sync first, so
 * nothing finished on this device is lost.
 */
export async function signOut(): Promise<void> {
  const supabase = await requireClient();
  await syncResults();
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
  if (IS_STAGING) void import("./access-sso").then((m) => m.pauseAccessSignIn());
  getResultStore().clearResults();
  notifyResultsChanged();
}

/** Delete the account and everything stored with it, then return to guest. */
export async function deleteAccount(): Promise<void> {
  const supabase = await requireClient();
  // Stop billing first: a deleted account must never be charged again. If
  // this fails, the account stays, so the player can try again.
  if (PREMIUM_ENABLED) await cancelSubscriptions();
  const { error } = await supabase.rpc("delete_my_account");
  if (error) throw new Error(`Could not delete your account: ${error.message}`);
  await supabase.auth.signOut({ scope: "local" });
  getResultStore().clearResults();
  notifyResultsChanged();
}
