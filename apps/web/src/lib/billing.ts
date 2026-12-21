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
 * account has Premium (nothing to buy); otherwise the page navigates away.
 */
export async function startCheckout(): Promise<"redirecting" | "already"> {
  track({ name: "checkout_start" });
  let reply: Record<string, unknown>;
  try {
    reply = await callBilling({ action: "checkout", returnUrl: returnUrl() });
  } catch (err) {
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

/** Stop every subscription of this account now. Run before deleting the account. */
export async function cancelSubscriptions(): Promise<void> {
  await callBilling({ action: "cancel" });
}
