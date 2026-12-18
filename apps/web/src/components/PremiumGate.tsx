"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccount } from "@/lib/account";
import { startCheckout } from "@/lib/billing";
import { PREMIUM_PRICE_LABEL } from "@/lib/config";
import { refreshPremium } from "@/lib/premium";
import { AccountDialog } from "./AccountDialog";
import { GameLoader } from "./GameFrame";
import { MewtexSays } from "./MewtexSays";

/**
 * Shown in place of a past day the player has not played, when they don't
 * have Premium. Guests sign in first; signed-in players go to Stripe Checkout.
 */
export function PremiumGate({ puzzleNumber }: { puzzleNumber: number }) {
  const account = useAccount();
  const [signInOpen, setSignInOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signedIn = account.status === "signed-in";

  async function buy() {
    setBusy(true);
    setError(null);
    try {
      if ((await startCheckout()) === "already") {
        refreshPremium();
        window.location.reload();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="notice notice-stack premium-gate" data-premium-gate>
      <MewtexSays mood="smug" line="Think you can beat my back catalogue? That costs extra." />
      <p className="premium-gate-title">Puzzle #{puzzleNumber} is a Premium day</p>
      <p className="muted">
        Today&apos;s puzzles are free. Premium unlocks every past day for {PREMIUM_PRICE_LABEL}. Cancel any time.
      </p>
      {signedIn ? (
        <button type="button" className="primary-button" disabled={busy} onClick={() => void buy()}>
          {busy ? "Opening checkout..." : `Get Premium for ${PREMIUM_PRICE_LABEL}`}
        </button>
      ) : (
        <button
          type="button"
          className="primary-button"
          disabled={account.status === "loading"}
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
        <Link href="/" className="ghost-button">
          Play today&apos;s puzzles
        </Link>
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
