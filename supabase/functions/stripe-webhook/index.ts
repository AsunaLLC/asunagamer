// Stripe -> public.entitlements. Stripe calls this; it has no Supabase session,
// so JWT verification is off for it (supabase/config.jsonc) and the Stripe
// signature is checked instead.
//
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET.
// Events: customer.subscription.created, .updated, .deleted, checkout.session.completed.

import { createClient } from "npm:@supabase/supabase-js@2";
import { entitlementFromSubscription, serverKey, verifyStripeSignature } from "../_shared/billing.ts";
import { stripeClient, syncEntitlement } from "../_shared/store.ts";

const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", serverKey(Deno.env), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const stripe = stripeClient(STRIPE_SECRET_KEY);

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
    // Whose subscription it is, then everything that customer has, read fresh:
    // events arrive out of order, and an old subscription's event must not
    // overwrite the one that counts now.
    const sub = entitlementFromSubscription(await stripe("GET", `subscriptions/${encodeURIComponent(subscriptionId)}`));
    if (!sub) {
      console.warn(`stripe-webhook: ${event.id} subscription ${subscriptionId} is not a Purrhaps subscription`);
      return new Response(JSON.stringify({ received: true, ignored: "not ours" }), { status: 200 });
    }
    const result = await syncEntitlement(admin, stripe, sub.stripe_customer_id, sub.user_id);
    return new Response(JSON.stringify({ received: true, result }), { status: 200 });
  } catch (err) {
    console.error("stripe-webhook:", err);
    // Non-2xx makes Stripe retry later.
    return new Response("Error", { status: 500 });
  }
});
