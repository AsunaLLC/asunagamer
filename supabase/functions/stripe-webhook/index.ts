// Stripe -> public.entitlements. Stripe calls this; it has no Supabase session,
// so JWT verification is off for it (supabase/config.jsonc) and the Stripe
// signature is checked instead.
//
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET.
// Events: customer.subscription.created, .updated, .deleted, checkout.session.completed.

import { createClient } from "npm:@supabase/supabase-js@2";
import { entitlementFromSubscription, verifyStripeSignature, serverKey } from "../_shared/billing.ts";

const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", serverKey(Deno.env), {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** Read the subscription fresh from Stripe, so out-of-order events can't leave stale state. */
async function fetchSubscription(id: string): Promise<unknown> {
  const res = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${STRIPE_SECRET_KEY}` },
  });
  if (!res.ok) throw new Error(`Stripe subscription ${id}: ${res.status}`);
  return res.json();
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET) {
    console.error("stripe-webhook: missing STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET");
    return new Response("Not configured", { status: 503 });
  }

  const payload = await req.text();
  if (!(await verifyStripeSignature(payload, req.headers.get("Stripe-Signature"), STRIPE_WEBHOOK_SECRET))) {
    return new Response("Bad signature", { status: 400 });
  }

  const event = JSON.parse(payload) as { id: string; type: string; data: { object: Record<string, unknown> } };
  let subscriptionId: string | null = null;
  if (event.type.startsWith("customer.subscription.")) {
    subscriptionId = typeof event.data.object.id === "string" ? event.data.object.id : null;
  } else if (event.type === "checkout.session.completed") {
    subscriptionId = typeof event.data.object.subscription === "string" ? event.data.object.subscription : null;
  }
  if (!subscriptionId) return new Response(JSON.stringify({ received: true, ignored: event.type }), { status: 200 });

  try {
    const row = entitlementFromSubscription(await fetchSubscription(subscriptionId));
    if (!row) {
      console.warn(`stripe-webhook: ${event.id} subscription ${subscriptionId} is not a Purrhaps subscription`);
      return new Response(JSON.stringify({ received: true, ignored: "not ours" }), { status: 200 });
    }
    // A player holds one Premium row; a newer subscription replaces an ended one.
    const { data: existing } = await admin
      .from("entitlements")
      .select("stripe_subscription_id, status")
      .eq("user_id", row.user_id)
      .maybeSingle();
    if (
      existing &&
      existing.stripe_subscription_id !== row.stripe_subscription_id &&
      ["active", "trialing"].includes(existing.status as string) &&
      !["active", "trialing"].includes(row.status)
    ) {
      // An old, ended subscription must not overwrite a live one.
      return new Response(JSON.stringify({ received: true, ignored: "older subscription" }), { status: 200 });
    }
    const { error } = await admin.from("entitlements").upsert(row, { onConflict: "user_id" });
    if (error) {
      // 23503: the account was deleted; nothing to grant.
      if (error.code === "23503") return new Response(JSON.stringify({ received: true, ignored: "no account" }), { status: 200 });
      throw new Error(error.message);
    }
    return new Response(JSON.stringify({ received: true }), { status: 200 });
  } catch (err) {
    console.error("stripe-webhook:", err);
    // Non-2xx makes Stripe retry later.
    return new Response("Error", { status: 500 });
  }
});
