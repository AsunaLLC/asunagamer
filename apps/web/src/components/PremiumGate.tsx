"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccount } from "@/lib/account";
import { PREMIUM_PRICE_LABEL } from "@/lib/config";
import { refreshPremium, usePremium } from "@/lib/premium";
import { Dialog } from "./Dialog";
import { GameLoader } from "./GameFrame";
import { MewtexSays } from "./MewtexSays";
import { AccountDialog, PaymentFailed, preloadAccount, preloadOn, SubscriptionCancelled } from "./OnDemand";

/**
 * What the player tried to open: an unplayed past day, a random game that
 * isn't today's free one, another random game after the free one (`href`
 * reopens it), or All days.
 */
export type PremiumFeature =
  | { kind: "day"; puzzleNumber: number }
  | { kind: "spin" }
  | { kind: "spin-played"; href?: string }
  | { kind: "browse" };

function copyFor(feature: PremiumFeature): { line: string; title: string } {
  switch (feature.kind) {
    case "day":
      return { line: "Think you can beat my back catalogue? That costs extra.", title: `Puzzle #${feature.puzzleNumber} is a Premium day` };
    case "spin":
      return { line: "One random game a day is on the house. This isn't it.", title: "This random game is Premium" };
    case "spin-played":
      return { line: "One a day is on the house, and you've had it. The rest cost extra.", title: "You've played today's free random game" };
    case "browse":
      return { line: "My back catalogue is for Premium players. Today's three are on the house.", title: "All days is Premium" };
  }
}

/**
 * Shown in place of something Premium (a past day the player has not played,
 * or the random spin) when they don't have it. Guests sign in first;
 * signed-in players go to Stripe Checkout, or fix the payment that failed on
 * the subscription they have. `onDismiss` swaps the way back to
 * today for a "Not now" button, for use inside a dialog.
 */
export function PremiumGate({ feature, onDismiss }: { feature: PremiumFeature; onDismiss?: () => void }) {
  const account = useAccount();
  const [signInOpen, setSignInOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const premium = usePremium();
  const [cancelled, setCancelled] = useState(false);
  const signedIn = account.status === "signed-in";
  const paymentFailed = signedIn && premium.status === "ready" && !premium.value.premium && premium.value.paymentFailed === true;
  const copy = copyFor(feature);

  async function buy() {
    setBusy(true);
    setError(null);
    try {
      const { startCheckout } = await import("@/lib/billing");
      const result = await startCheckout();
      if (result === "redirecting") return;
      refreshPremium();
      if (result === "already") window.location.reload();
      else setBusy(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="notice notice-stack premium-gate" data-premium-gate>
      <MewtexSays mood="smug" line={copy.line} />
      {!paymentFailed && (
        <>
          <p className="premium-gate-title">{copy.title}</p>
          <p className="muted">
            Today&apos;s puzzles and one random game a day are free. Premium unlocks every past day, All days and
            unlimited random games for{" "}
            {PREMIUM_PRICE_LABEL}, tax included. It renews every month until you cancel. Outside the US, you usually
            pay in your own currency. Premium isn&apos;t available in every country.
          </p>
        </>
      )}
      {cancelled && !paymentFailed && <SubscriptionCancelled />}
      {paymentFailed ? (
        <PaymentFailed onCancelled={() => setCancelled(true)} />
      ) : signedIn ? (
        <button type="button" className="primary-button" disabled={busy} onClick={() => void buy()}>
          {busy ? "Opening checkout..." : `Get Premium for ${PREMIUM_PRICE_LABEL}`}
        </button>
      ) : (
        <button
          type="button"
          className="primary-button"
          disabled={account.status === "loading"}
          {...preloadOn(preloadAccount)}
          onClick={() => setSignInOpen(true)}
        >
          Sign in to get Premium
        </button>
      )}
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        {feature.kind === "spin-played" && feature.href && (
          <a className="ghost-button" href={feature.href}>
            See today&apos;s free game
          </a>
        )}
        {onDismiss ? (
          <button type="button" className="ghost-button" onClick={onDismiss}>
            Not now
          </button>
        ) : (
          <Link href="/" className="ghost-button">
            Play today&apos;s puzzles
          </Link>
        )}
      </div>
      <AccountDialog open={signInOpen} onClose={() => setSignInOpen(false)} />
    </div>
  );
}

/** While Premium is being checked (or confirmed after checkout). */
export function PremiumChecking() {
  return (
    <div className="game-slot">
      <GameLoader label="Checking your Premium..." />
    </div>
  );
}

/** The Premium sheet in a dialog, for a locked button: "Not now" closes it. */
export function PremiumDialog({ open, onClose, feature, title }: { open: boolean; onClose(): void; feature: PremiumFeature; title: string }) {
  return (
    <Dialog open={open} title={title} onClose={onClose} centered>
      <PremiumGate feature={feature} onDismiss={onClose} />
    </Dialog>
  );
}
