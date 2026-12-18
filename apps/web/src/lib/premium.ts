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

/** One check per signed-in user per page load, shared by every caller. */
let cache: { key: string; promise: Promise<PremiumStatus> } | null = null;

async function fetchPremiumStatus(): Promise<PremiumStatus> {
  const supabase = getSupabase();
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

/** Forget the cached answer, e.g. after returning from checkout. */
export function refreshPremium(): void {
  cache = null;
}

export function usePremium(): PremiumState {
  const account = useAccount();
  // Key the check by who is signed in, so switching accounts re-checks.
  const key = account.status === "signed-in" ? (account.email ?? "signed-in") : null;
  const [state, setState] = useState<{ key: string | null; value: PremiumState }>({
    key: null,
    value: { status: "unknown" },
  });

  useEffect(() => {
    if (account.status === "loading") return;
    if (key === null) {
      setState({ key: null, value: NONE });
      return;
    }
    let live = true;
    loadPremiumStatus(key).then(
      (value) => {
        if (live) setState({ key, value: { status: "ready", value } });
      },
      (err: unknown) => {
        console.warn(err);
        if (live) setState({ key, value: NONE });
      },
    );
    return () => {
      live = false;
    };
  }, [account.status, key]);

  if (account.status === "loading") return { status: "unknown" };
  return state.key === key ? state.value : { status: "unknown" };
}
