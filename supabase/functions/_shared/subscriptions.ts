/**
 * One subscription per player: which Stripe subscription counts, when a new
 * checkout may open, and how subscriptions are cancelled. Stripe is asked every
 * time, because our own table can lag behind it. No Deno globals and no
 * network of its own (`stripe` is passed in), so it runs under Vitest.
 */

import { type EntitlementRow, entitlementFromSubscription, type SubscriptionStatus } from "./billing.ts";

export type StripeCall = (
  method: "GET" | "POST" | "DELETE",
  path: string,
  params?: Record<string, string>,
) => Promise<unknown>;

export interface StripeSubscription {
  id: string;
  status: SubscriptionStatus;
  created: number;
  /** When it is set to end, if the player cancelled. */
  cancel_at: number | null;
}

interface CheckoutSession {
  id: string;
  status: "open" | "complete" | "expired";
  url: string | null;
  success_url: string | null;
  metadata: Record<string, string> | null;
  managed_payments: { enabled: boolean } | null;
}

/** Paid for (or on trial): Premium is on. */
const LIVE: readonly string[] = ["active", "trialing"];
/** Still a subscription, but it can't collect: Premium is off, and Stripe may yet charge for it. */
const FAILING: readonly string[] = ["past_due", "unpaid", "paused"];
/** Over for good: the player may subscribe again. */
const ENDED: readonly string[] = ["canceled", "incomplete_expired"];

export const isLive = (status: string) => LIVE.includes(status);
export const isFailing = (status: string) => FAILING.includes(status);

const rank = (status: string) => (isLive(status) ? 3 : isFailing(status) ? 2 : ENDED.includes(status) ? 0 : 1);

/**
 * The subscription that decides a player's Premium: a live one, else a failing
 * one (the first they took out, if there are ever two), else the newest.
 */
export function currentSubscription<T extends { status: string; created: number }>(subs: readonly T[]): T | null {
  const byAge = (a: T, b: T) => (rank(a.status) > 1 ? a.created - b.created : b.created - a.created);
  return [...subs].sort((a, b) => rank(b.status) - rank(a.status) || byAge(a, b))[0] ?? null;
}

/** Subscriptions still running beside the one that counts. There should never be any. */
export function extraSubscriptions(subs: readonly StripeSubscription[], userId: string): StripeSubscription[] {
  const running = subs.filter(
    (sub) =>
      (isLive(sub.status) || isFailing(sub.status)) && entitlementFromSubscription(sub)?.user_id === userId,
  );
  const keep = currentSubscription(running);
  return running.filter((sub) => sub !== keep);
}

/** The entitlement row for `userId`, from every subscription their customer has. */
export function currentEntitlement(
  subs: readonly StripeSubscription[],
  userId: string,
  readAt: Date,
): EntitlementRow | null {
  const mine = subs.flatMap((sub) => {
    const row = entitlementFromSubscription(sub, readAt);
    return row?.user_id === userId ? [{ row, status: sub.status, created: sub.created }] : [];
  });
  return currentSubscription(mine)?.row ?? null;
}

async function listAll<T extends { id: string }>(stripe: StripeCall, path: string): Promise<T[]> {
  const all: T[] = [];
  for (;;) {
    const last = all.at(-1);
    const page = (await stripe("GET", `${path}&limit=100${last ? `&starting_after=${last.id}` : ""}`)) as {
      data: T[];
      has_more?: boolean;
    };
    all.push(...page.data);
    if (!page.has_more || page.data.length === 0) return all;
  }
}

export function listSubscriptions(stripe: StripeCall, customer: string): Promise<StripeSubscription[]> {
  return listAll(stripe, `subscriptions?customer=${encodeURIComponent(customer)}&status=all`);
}

function listOpenCheckouts(stripe: StripeCall, customer: string): Promise<CheckoutSession[]> {
  return listAll(stripe, `checkout/sessions?customer=${encodeURIComponent(customer)}&status=open`);
}

/** Close a Checkout page so it can't be paid. False when it was paid first. */
async function closeCheckout(stripe: StripeCall, id: string): Promise<boolean> {
  const path = `checkout/sessions/${encodeURIComponent(id)}`;
  try {
    await stripe("POST", `${path}/expire`);
    return true;
  } catch (err) {
    const session = (await stripe("GET", path)) as CheckoutSession;
    if (session.status === "open") throw err;
    return session.status === "expired";
  }
}

export type CheckoutResult =
  | { kind: "open"; url: string; sessionId: string; created: boolean }
  /** Already subscribed: nothing to buy. */
  | { kind: "active" }
  /** Subscribed, but the payment is failing: fix or cancel that one first. */
  | { kind: "payment-failed" }
  /** Another checkout is being paid right now. */
  | { kind: "busy" }
  /** Sales are closed: the price is turned off in Stripe (docs/stripe-go-live.md). */
  | { kind: "closed" };

/**
 * Open a Checkout page, unless the customer already has a subscription. Leaves
 * at most one payable page per customer: asking again returns the same page,
 * and any other open page is closed. Run it under the player's checkout claim.
 *
 * Every sale goes through Managed Payments: Stripe (as Link) is the merchant of
 * record and handles sales tax and VAT, only for subscriptions bought this way.
 */
export async function openCheckout(
  stripe: StripeCall,
  options: { customer: string; userId: string; price: string; successUrl: string; cancelUrl: string },
): Promise<CheckoutResult> {
  const { customer, userId, price, successUrl, cancelUrl } = options;
  // Pages before subscriptions: a page paid in between then shows up as a
  // subscription, or as a page that can no longer be closed.
  const pages = await listOpenCheckouts(stripe, customer);
  const subs = await listSubscriptions(stripe, customer);
  const current = currentSubscription(subs);
  const blocked = current !== null && (isLive(current.status) || isFailing(current.status));
  // A first payment that never finished: start over rather than wait a day for Stripe to drop it.
  const unfinished = subs.filter((sub) => sub.status === "incomplete");

  const reusable =
    blocked || unfinished.length > 0
      ? undefined
      : pages.find(
          (page) =>
            page.url && page.success_url === successUrl && page.metadata?.price === price && page.managed_payments?.enabled,
        );
  for (const page of pages) {
    if (page !== reusable && !(await closeCheckout(stripe, page.id)) && !blocked) return { kind: "busy" };
  }
  if (blocked) return { kind: isLive(current.status) ? "active" : "payment-failed" };
  if (reusable?.url) return { kind: "open", url: reusable.url, sessionId: reusable.id, created: false };

  for (const sub of unfinished) await endSubscription(stripe, sub.id);
  const request = stripe("POST", "checkout/sessions", {
    mode: "subscription",
    customer,
    client_reference_id: userId,
    "line_items[0][price]": price,
    "line_items[0][quantity]": "1",
    "managed_payments[enabled]": "true",
    "metadata[price]": price,
    "subscription_data[metadata][user_id]": userId,
    success_url: successUrl,
    cancel_url: cancelUrl,
  });
  let session: CheckoutSession;
  try {
    session = (await request) as CheckoutSession;
  } catch (err) {
    // Stripe gives this no error code, only the sentence.
    if (err instanceof Error && /price specified is inactive/i.test(err.message)) return { kind: "closed" };
    throw err;
  }
  if (!session.url) throw new Error(`Checkout session ${session.id} has no page`);
  return { kind: "open", url: session.url, sessionId: session.id, created: true };
}

/** Cancel a subscription now. Fine if it had already ended (a double tap). */
async function endSubscription(stripe: StripeCall, id: string, params?: Record<string, string>): Promise<void> {
  const path = `subscriptions/${encodeURIComponent(id)}`;
  try {
    await stripe("DELETE", path, params);
  } catch (err) {
    const sub = (await stripe("GET", path)) as StripeSubscription;
    if (!ENDED.includes(sub.status)) throw err;
  }
}

/**
 * Cancel the customer's subscriptions now and void what they still owe, so
 * nothing is charged later (cancelling alone leaves the failed invoice open).
 *
 * "failing" cancels only subscriptions whose payment is failing: one that was
 * paid a moment ago stays. "all" is for deleting an account, and also closes
 * open Checkout pages. Safe to repeat after an error.
 */
export async function cancelSubscriptions(
  stripe: StripeCall,
  customer: string,
  which: "failing" | "all",
): Promise<number> {
  if (which === "all") {
    for (const page of await listOpenCheckouts(stripe, customer)) await closeCheckout(stripe, page.id);
  }
  let cancelled = 0;
  for (const sub of await listSubscriptions(stripe, customer)) {
    const ended = ENDED.includes(sub.status);
    if (!ended && which === "failing" && !isFailing(sub.status)) continue;
    if (!ended) {
      await endSubscription(stripe, sub.id);
      cancelled++;
    }
    await voidOwed(stripe, sub.id);
  }
  return cancelled;
}

/**
 * Everything the customer has, after finishing any cancellation made on
 * Stripe's own pages (the portal, Link) while a payment was owed. Those only
 * set an end date: Stripe would keep trying the card for a player who has just
 * been told they cancelled, so end it now, as our own Cancel button does.
 */
export async function settledSubscriptions(stripe: StripeCall, customer: string): Promise<StripeSubscription[]> {
  const subs = await listSubscriptions(stripe, customer);
  if (!subs.some((sub) => isFailing(sub.status) && sub.cancel_at)) return subs;
  await cancelSubscriptions(stripe, customer, "failing");
  return listSubscriptions(stripe, customer);
}

/** Drop a cancelled subscription's unpaid invoices. Fine if another request dropped them first. */
async function voidOwed(stripe: StripeCall, subscription: string): Promise<void> {
  const query = `invoices?subscription=${encodeURIComponent(subscription)}&status=open`;
  for (const { id } of await listAll<{ id: string }>(stripe, query)) {
    const path = `invoices/${encodeURIComponent(id)}`;
    try {
      await stripe("POST", `${path}/void`);
    } catch (err) {
      const invoice = (await stripe("GET", path)) as { status: string };
      if (invoice.status === "open") throw err;
    }
  }
}

/**
 * The backstop behind checkout's own check: end every subscription but the one
 * that counts, however it came about (the Stripe dashboard, say). Time already
 * paid for on an extra one becomes credit towards the next renewal. Returns
 * the ids it ended. Run it under the player's checkout claim.
 */
export async function endExtraSubscriptions(stripe: StripeCall, customer: string, userId: string): Promise<string[]> {
  const extras = extraSubscriptions(await listSubscriptions(stripe, customer), userId);
  for (const sub of extras) {
    await endSubscription(stripe, sub.id, sub.status === "active" ? { prorate: "true", invoice_now: "true" } : undefined);
    await voidOwed(stripe, sub.id);
  }
  return extras.map((sub) => sub.id);
}
