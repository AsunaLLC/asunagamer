import { useEffect, useState } from "react";
import { useAccount } from "./account";
import { type PremiumStatus, parsePremiumStatus } from "./premium-status";
import { getSupabase } from "./supabase";

/**
 * Whether the signed-in player has Purrhaps Premium (past days). Guests and
 * guest-only builds never have it. `unknown` until the check finishes, so the
 * prerendered page and the first client render agree; callers must treat
 * `unknown` as locked, never as unlocked.
 *
 * The answer comes from the database (`premium_status()`), which also holds
 * the staff list. Nothing in this file can grant Premium on its own.
 */
export type PremiumState = { status: "unknown" } | { status: "ready"; value: PremiumStatus };

const NONE: PremiumState = { status: "ready", value: { premium: false } };

const CHECKOUT_POLLS = 10;
const CHECKOUT_POLL_MS = 2000;

/** `?premium=success|cancelled`, added to the return address of Stripe Checkout. */
export function checkoutReturn(): "success" | "cancelled" | null {
  const value = new URLSearchParams(window.location.search).get("premium");
  return value === "success" || value === "cancelled" ? value : null;
}

function clearCheckoutReturn(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("premium")) return;
  url.searchParams.delete("premium");
  window.history.replaceState(window.history.state, "", url);
}

/** One check per signed-in user per page load, shared by every caller. */
let cache: { key: string; promise: Promise<PremiumStatus> } | null = null;

async function fetchPremiumStatus(): Promise<PremiumStatus> {
  const supabase = await getSupabase();
  if (!supabase) return { premium: false };
  const { data, error } = await supabase.rpc("premium_status");
  if (error) throw new Error(error.message);
  return parsePremiumStatus(data);
}

function loadPremiumStatus(key: string): Promise<PremiumStatus> {
  if (cache?.key !== key) {
    const promise = fetchPremiumStatus().catch((err: unknown) => {
      // Don't keep a failure: the next caller tries again.
      if (cache?.promise === promise) cache = null;
      throw err;
    });
    cache = { key, promise };
  }
  return cache.promise;
}

const watchers = new Set<() => void>();
let watchingPageShow = false;

/** Ask again, e.g. after cancelling: every `usePremium()` on the page updates. */
export function refreshPremium(): void {
  cache = null;
  for (const recheck of watchers) recheck();
}

function watchPremium(recheck: () => void): () => void {
  watchers.add(recheck);
  if (!watchingPageShow) {
    watchingPageShow = true;
    // Back from Stripe with the Back button: the page is restored as it was, card fixed or not.
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) refreshPremium();
    });
  }
  return () => void watchers.delete(recheck);
}

export function usePremium(): PremiumState {
  const account = useAccount();
  // Key the check by who is signed in, so switching accounts re-checks.
  const key = account.status === "signed-in" ? (account.email ?? "signed-in") : null;
  const [state, setState] = useState<{ key: string | null; value: PremiumState }>({
    key: null,
    value: { status: "unknown" },
  });
  const [checks, setChecks] = useState(0);
  useEffect(() => watchPremium(() => setChecks((n) => n + 1)), []);

  useEffect(() => {
    if (account.status === "loading") return;
    if (key === null) {
      setState({ key: null, value: NONE });
      return;
    }
    let live = true;
    void (async () => {
      // Back from Stripe Checkout: the webhook may land a few seconds after
      // the player does, so keep asking for a while before saying no.
      const returning = checkoutReturn() === "success";
      for (let attempt = 0; ; attempt++) {
        let value: PremiumStatus;
        try {
          value = await loadPremiumStatus(key);
        } catch (err) {
          console.warn(err);
          value = { premium: false };
        }
        if (!live) return;
        if (value.premium || !returning || attempt >= CHECKOUT_POLLS) {
          setState({ key, value: { status: "ready", value } });
          clearCheckoutReturn();
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, CHECKOUT_POLL_MS));
        if (!live) return;
        cache = null;
      }
    })();
    return () => {
      live = false;
    };
  }, [account.status, key, checks]);

  if (account.status === "loading") return { status: "unknown" };
  return state.key === key ? state.value : { status: "unknown" };
}
