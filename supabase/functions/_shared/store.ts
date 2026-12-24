// Database and Stripe access shared by `billing` and `stripe-webhook` (Deno only).

import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { type EntitlementRow, formEncode } from "./billing.ts";
import {
  currentEntitlement,
  endExtraSubscriptions,
  extraSubscriptions,
  settledSubscriptions,
  type StripeCall,
} from "./subscriptions.ts";

const STRIPE_TIMEOUT_MS = 10_000;
/** Pinned, so an account's default can't change the answers. Managed Payments needs 2025-03-31.basil or later. */
const STRIPE_VERSION = "2026-11-18.endive";

export function stripeClient(secretKey: string): StripeCall {
  return async (method, path, params) => {
    const res = await fetch(`https://api.stripe.com/v1/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Stripe-Version": STRIPE_VERSION,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params && method !== "GET" ? formEncode(params) : undefined,
      signal: AbortSignal.timeout(STRIPE_TIMEOUT_MS),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`Stripe ${path}: ${data?.error?.message ?? res.status}`);
    return data;
  };
}

/**
 * Save a row unless the stored one was read from Stripe later (`updated_at` is
 * when the read began). Events arrive together and out of order; the newest
 * read must win, or a paid renewal could be left showing as failed.
 */
async function saveEntitlement(admin: SupabaseClient, row: EntitlementRow): Promise<"saved" | "stale" | "unknown player"> {
  const { data, error } = await admin
    .from("entitlements")
    .update(row)
    .eq("user_id", row.user_id)
    .lte("updated_at", row.updated_at)
    .select("user_id");
  // 23503: no such account (deleted, or another project sharing this Stripe
  // account), or not this player's customer. Nothing to grant either way.
  if (error?.code === "23503") return "unknown player";
  if (error) throw new Error(error.message);
  if (data.length > 0) return "saved";
  const { error: insertError } = await admin.from("entitlements").insert(row);
  if (!insertError) return "saved";
  if (insertError.code === "23503") return "unknown player";
  if (insertError.code === "23505" && insertError.message.includes("entitlements_pkey")) return "stale";
  throw new Error(insertError.message);
}

/**
 * Copy what Stripe says about this customer's subscriptions into
 * `entitlements`, and end any second one.
 */
export async function syncEntitlement(
  admin: SupabaseClient,
  stripe: StripeCall,
  customer: string,
  userId: string,
): Promise<string> {
  const readAt = new Date();
  const subs = await settledSubscriptions(stripe, customer);
  const row = currentEntitlement(subs, userId, readAt);
  if (!row) return "no subscription";
  const saved = await saveEntitlement(admin, row);
  if (saved === "unknown player" || extraSubscriptions(subs, userId).length === 0) return saved;

  const token = await claimCheckout(admin, userId);
  if (!token) throw new Error(`Two subscriptions for ${customer}, and a checkout is in the way`);
  try {
    const ended = await endExtraSubscriptions(stripe, customer, userId);
    console.error(`billing: ended extra subscriptions of ${customer}: ${ended.join(", ") || "none left"}`);
  } finally {
    await releaseCheckout(admin, userId, token);
  }
  return saved;
}

const CLAIM_SECONDS = 60;
const CLAIM_WAIT_MS = 10_000;

/** Take the player's one checkout slot, waiting a moment for another request to finish. Null if it doesn't. */
export async function claimCheckout(admin: SupabaseClient, userId: string): Promise<string | null> {
  const token = crypto.randomUUID();
  const deadline = Date.now() + CLAIM_WAIT_MS;
  for (;;) {
    const now = Date.now();
    // One UPDATE: Postgres lets only one of several concurrent claims match.
    const { data, error } = await admin
      .from("stripe_customers")
      .update({ checkout_token: token, checkout_until: new Date(now + CLAIM_SECONDS * 1000).toISOString() })
      .eq("user_id", userId)
      .or(`checkout_until.is.null,checkout_until.lt.${new Date(now).toISOString()}`)
      .select("user_id");
    if (error) throw new Error(error.message);
    if (data.length > 0) return token;
    if (now > deadline) return null;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

/** Give the slot back. False when it had run out and may belong to someone else. */
export async function releaseCheckout(admin: SupabaseClient, userId: string, token: string): Promise<boolean> {
  const { data, error } = await admin
    .from("stripe_customers")
    .update({ checkout_token: null, checkout_until: null })
    .eq("user_id", userId)
    .eq("checkout_token", token)
    .select("user_id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}
