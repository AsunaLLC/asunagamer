"use client";

import { type ComponentType, useEffect, useState } from "react";
import type * as AccountModule from "./AccountDialog";
import type * as PaymentModule from "./PaymentFailed";
import type * as PremiumModule from "./PremiumGate";
import type * as SpinModule from "./SpinDialog";

/**
 * Dialogs and notices that only open after a tap, or show for a few players,
 * load on demand so they stay out of every page's first download (Lighthouse
 * budgets, apps/web/perf). Each renders nothing until it is first needed,
 * then the real component, which stays mounted. Openers call `preload*` on
 * hover, press or focus, so the code is usually in before the click lands.
 */
function onDemand<M>(load: () => Promise<M>) {
  let loaded: M | null = null;
  let pending: Promise<M> | null = null;
  const preload = (): Promise<M> => {
    pending ??= load().then(
      (m) => (loaded = m),
      (err: unknown) => {
        // A failed download (offline?) isn't kept: the next open tries again.
        pending = null;
        throw err;
      },
    );
    return pending;
  };
  function useModule(wanted: boolean): M | null {
    const [mod, setMod] = useState<M | null>(loaded);
    useEffect(() => {
      if (mod || !wanted) return;
      let live = true;
      preload().then(
        (m) => {
          if (live) setMod(m);
        },
        (err: unknown) => console.warn(err),
      );
      return () => {
        live = false;
      };
    }, [mod, wanted]);
    return mod;
  }
  /** `pick` chooses the export; the component renders once `open` (default true) has first been set. */
  function component<P extends object>(pick: (m: M) => ComponentType<P>) {
    return function OnDemandComponent(props: P) {
      const mod = useModule((props as { open?: boolean }).open !== false);
      if (!mod) return null;
      const Real = pick(mod);
      return <Real {...props} />;
    };
  }
  return { preload: () => void preload().catch(() => {}), component, useModule };
}

const resultArt = onDemand(() => import("@purrhaps/theme/resultMascot"));
export const preloadResultArt = resultArt.preload;
export const useResultArt = resultArt.useModule;

const account = onDemand<typeof AccountModule>(() => import("./AccountDialog"));
export const preloadAccount = account.preload;
export const AccountDialog = account.component((m) => m.AccountDialog);
export const AccountPanel = account.component((m) => m.AccountPanel);

const premium = onDemand<typeof PremiumModule>(() => import("./PremiumGate"));
export const preloadPremium = premium.preload;
export const PremiumDialog = premium.component((m) => m.PremiumDialog);

const spin = onDemand<typeof SpinModule>(() => import("./SpinDialog"));
export const preloadSpin = spin.preload;
export const SpinDialog = spin.component((m) => m.SpinDialog);

const payment = onDemand<typeof PaymentModule>(() => import("./PaymentFailed"));
export const PaymentFailed = payment.component((m) => m.PaymentFailed);
export const SubscriptionCancelled = payment.component((m) => m.SubscriptionCancelled);

/** Spread on an opener: starts the download on hover, press or keyboard focus. */
export function preloadOn(preload: () => void) {
  return { onPointerEnter: preload, onPointerDown: preload, onFocus: preload };
}
