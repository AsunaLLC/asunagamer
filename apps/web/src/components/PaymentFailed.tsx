"use client";

import { useState } from "react";
import { cancelFailedSubscription, openBillingPortal } from "@/lib/billing";
import { refreshPremium } from "@/lib/premium";

/**
 * For a player whose Premium payment failed: pay or change the card on
 * Stripe's page, or cancel here (Stripe's page doesn't offer to cancel while
 * a payment is owed). Takes the place of every "Get Premium" button, so the
 * player is never sold a second subscription. Confirms in place, never in
 * another dialog.
 */
export function PaymentFailed({ onCancelled }: { onCancelled(): void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    // None left to cancel: the payment went through after all, or it was cancelled in another tab.
    if ((await cancelFailedSubscription()) > 0) onCancelled();
    refreshPremium();
  }

  // Both steps keep two buttons in the same places, so focus stays put and a
  // double tap on "Cancel subscription" lands on "Keep it".
  return (
    <div className="payment-failed" data-payment-failed aria-busy={busy}>
      <p className="premium-gate-title">{confirming ? "Cancel your subscription?" : "Your payment didn't go through"}</p>
      <p className="muted">
        {confirming
          ? "It ends now, and the payment that failed is dropped. You won't be charged. You can subscribe again any time."
          : "Premium is off until it does. Update your card or pay now to turn it back on, or cancel your subscription."}
      </p>
      <button
        type="button"
        className={`primary-button account-wide${confirming ? " account-delete" : ""}`}
        disabled={busy}
        onClick={() => void run(confirming ? cancel : openBillingPortal)}
      >
        {confirming ? "Cancel subscription" : "Update card or pay"}
      </button>
      <button type="button" className="ghost-button account-wide" disabled={busy} onClick={() => setConfirming(!confirming)}>
        {confirming ? "Keep it" : "Cancel subscription"}
      </button>
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Shown where PaymentFailed was, once the subscription is cancelled. */
export function SubscriptionCancelled() {
  return (
    <p className="payment-cancelled" role="status">
      Subscription cancelled. You won&apos;t be charged.
    </p>
  );
}
