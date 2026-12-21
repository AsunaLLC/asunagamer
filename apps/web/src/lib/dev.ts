import { useEffect, useState } from "react";
import type { DevTier } from "./access";
import { useAccount } from "./account";
import { DEV_TIER_ENABLED } from "./config";
import { type DevState, parseIsDev } from "./dev-status";
import { getSupabase } from "./supabase";

export type { DevState } from "./dev-status";

const NOT_DEV: DevState = { status: "ready", dev: false };

/** One check per signed-in user per page load, shared by every caller. */
let cache: { key: string; promise: Promise<boolean> } | null = null;

async function fetchIsDev(): Promise<boolean> {
  const supabase = await getSupabase();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("is_dev");
  if (error) throw new Error(error.message);
  return parseIsDev(data);
}

function loadIsDev(key: string): Promise<boolean> {
  if (cache?.key !== key) {
    const promise = fetchIsDev().catch((err: unknown) => {
      if (cache?.promise === promise) cache = null;
      throw err;
    });
    cache = { key, promise };
  }
  return cache.promise;
}

/**
 * Whether the signed-in player is on the dev tier (`is_dev()` in the
 * database): Browse all games, `?unlock=1`, and days after today. Guests and
 * guest-only builds never are. `unknown` until the check finishes; callers
 * must treat `unknown` as not dev.
 *
 * Any failure, including a database without the dev-tier migration yet,
 * reads as not dev. Nothing in this file can grant it on its own.
 */
export function useDev(): DevState {
  const account = useAccount();
  const key = account.status === "signed-in" ? (account.email ?? "signed-in") : null;
  const [state, setState] = useState<{ key: string | null; value: DevState }>({ key: null, value: { status: "unknown" } });

  useEffect(() => {
    if (account.status === "loading") return;
    if (key === null) {
      setState({ key: null, value: NOT_DEV });
      return;
    }
    let live = true;
    loadIsDev(key)
      .catch((err: unknown) => {
        console.warn(err);
        return false;
      })
      .then((dev) => {
        if (live) setState({ key, value: { status: "ready", dev } });
      });
    return () => {
      live = false;
    };
  }, [account.status, key]);

  if (account.status === "loading") return { status: "unknown" };
  return state.key === key ? state.value : { status: "unknown" };
}

/** The dev tier as `dayAccess` and `showsDay` take it. */
export function useDevTier(): DevTier {
  return { enabled: DEV_TIER_ENABLED, dev: useDev() };
}
