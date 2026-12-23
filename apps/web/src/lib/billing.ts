import { flushEvents, track, trackError } from "./events";
import { getSupabase } from "./supabase";

/**
 * Talks to the `billing` Edge Function. Card details never touch this site:
 * the player is sent to pages Stripe hosts (Checkout, the customer portal).
 */

/** Only Stripe's own hosted pages may be opened from a billing reply. */
export function stripePageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const ok = url.protocol === "https:" && (url.hostname === "checkout.stripe.com" || url.hostname === "billing.stripe.com");
    return ok ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Checkout refused: the player's subscription has a payment that failed. */
class PaymentFailedError extends Error {}

async function callBilling(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const supabase = await getSupabase();
  if (!supabase) throw new Error("Accounts are not available.");
  const { data, error } = await supabase.functions.invoke("billing", { body });
  if (error) {
    let message = "Billing is unavailable. Try again in a minute.";
    // Already loaded with the client above.
    const { FunctionsHttpError } = await import("@supabase/supabase-js");
    if (error instanceof FunctionsHttpError) {
      const reply: unknown = await error.context.json().catch(() => null);
      if (typeof reply === "object" && reply !== null && typeof (reply as { error?: unknown }).error === "string") {
        message = (reply as { error: string }).error;
        if ((reply as { paymentFailed?: unknown }).paymentFailed === true) throw new PaymentFailedError(message);
      }
    }
    throw new Error(message);
  }
  return typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
}

/** The page to come back to after Stripe: this one, minus any earlier `premium=` flag. */
function returnUrl(): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("premium");
  url.hash = "";
  return url.toString();
}

/**
 * Send the player to Stripe Checkout for Premium. Resolves "already" when the
 * account has Premium (nothing to buy) and "payment-failed" when it has a
 * subscription to fix or cancel first; otherwise the page navigates away.
 */
export async function startCheckout(): Promise<"redirecting" | "already" | "payment-failed"> {
  track({ name: "checkout_start" });
  let reply: Record<string, unknown>;
  try {
    reply = await callBilling({ action: "checkout", returnUrl: returnUrl() });
  } catch (err) {
    if (err instanceof PaymentFailedError) return "payment-failed";
    trackError("checkout", err instanceof Error ? err.message : String(err));
    throw err;
  }
  if (reply.alreadyPremium === true) return "already";
  const url = stripePageUrl(reply.url);
  if (!url) {
    trackError("checkout", "no checkout url");
    throw new Error("Billing is unavailable. Try again in a minute.");
  }
  flushEvents();
  window.location.assign(url);
  return "redirecting";
}

/** Open the Stripe customer portal (cancel, card, receipts). */
export async function openBillingPortal(): Promise<void> {
  const reply = await callBilling({ action: "portal", returnUrl: returnUrl() });
  const url = stripePageUrl(reply.url);
  if (!url) throw new Error("Billing is unavailable. Try again in a minute.");
  window.location.assign(url);
}

/** Cancel a subscription whose payment is failing, and drop what it owes. Returns how many were cancelled. */
export async function cancelFailedSubscription(): Promise<number> {
  const reply = await callBilling({ action: "cancel-failed" });
  return typeof reply.cancelled === "number" ? reply.cancelled : 0;
}

/** Stop every subscription of this account now. Run before deleting the account. */
export async function cancelSubscriptions(): Promise<void> {
  await callBilling({ action: "cancel" });
}
