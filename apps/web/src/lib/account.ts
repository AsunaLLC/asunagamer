import type { Session } from "@supabase/supabase-js";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cancelSubscriptions } from "./billing";
import { ACCOUNTS_ENABLED, BASE_PATH, PREMIUM_ENABLED, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";
import { getResultStore } from "./storage";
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
  const supabase = getSupabase();
  if (!supabase) return;
  supabase.auth.onAuthStateChange((event, session) => {
    setState(fromSession(session));
    // Sync on page load and right after signing in. Supabase calls must not
    // run inside this callback (they would wait on the lock it holds), so defer.
    if (session && (event === "INITIAL_SESSION" || event === "SIGNED_IN")) {
      setTimeout(() => {
        syncResults().catch((err: unknown) => console.warn(err));
      }, 0);
    }
  });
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

function requireClient() {
  const supabase = getSupabase();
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
      return OAUTH_PROVIDERS.filter((p) => (external as Record<string, unknown>)[p] === true);
    } catch {
      return [];
    }
  })();
  return enabledProviders;
}

/** `null` until the check above finishes. */
export function useEnabledProviders(): OAuthProvider[] | null {
  const [providers, setProviders] = useState<OAuthProvider[] | null>(null);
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
  const supabase = requireClient();
  try {
    window.sessionStorage.setItem(RETURN_KEY, window.location.pathname + window.location.search);
  } catch {
    // Not fatal: the callback falls back to the home page.
  }
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: callbackUrl() } });
  if (error) throw new Error(error.message);
}

/** Email a 6-digit sign-in code. Creates the account on first use. */
export async function sendEmailCode(email: string): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: callbackUrl() },
  });
  if (error) throw new Error(error.message);
}

export async function verifyEmailCode(email: string, code: string): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) throw new Error(error.message);
}

/**
 * Sign out and forget this device's results: they live in the account now,
 * and a shared device should not keep showing them. One last sync first, so
 * nothing finished on this device is lost.
 */
export async function signOut(): Promise<void> {
  const supabase = requireClient();
  await syncResults();
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
  getResultStore().clearResults();
  notifyResultsChanged();
}

/** Delete the account and everything stored with it, then return to guest. */
export async function deleteAccount(): Promise<void> {
  const supabase = requireClient();
  // Stop billing first: a deleted account must never be charged again. If
  // this fails, the account stays, so the player can try again.
  if (PREMIUM_ENABLED) await cancelSubscriptions();
  const { error } = await supabase.rpc("delete_my_account");
  if (error) throw new Error(`Could not delete your account: ${error.message}`);
  await supabase.auth.signOut({ scope: "local" });
  getResultStore().clearResults();
  notifyResultsChanged();
}
