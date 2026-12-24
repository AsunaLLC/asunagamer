// Purrhaps Premium billing, called by the web app with the player's session.
//
//   POST { action: "checkout", returnUrl }  -> { url } of a Stripe Checkout page, or
//                                              { alreadyPremium: true }, or
//                                              409 { error, paymentFailed: true }
//   POST { action: "portal", returnUrl }    -> { url } of the Stripe customer portal
//   POST { action: "cancel-failed" }        -> { cancelled: n }, subscriptions whose payment is failing
//   POST { action: "cancel" }               -> { cancelled: n }, before account deletion
//
// A player never gets a second subscription: checkout asks Stripe (not our
// table) what they have, one request at a time (_shared/subscriptions.ts).
//
// Secrets (supabase secrets set): STRIPE_SECRET_KEY, STRIPE_PRICE_ID,
// SITE_ORIGINS (comma-separated, e.g. "https://purrhaps.io/,https://staging.purrhaps.io/,http://localhost:3000").
// SUPABASE_URL and SUPABASE_SECRET_KEYS (or the legacy service role key) come from the platform.

import { createClient } from "npm:@supabase/supabase-js@2";
import { allowedReturnUrl, serverKey, withPremiumParam } from "../_shared/billing.ts";
import { claimCheckout, releaseCheckout, stripeClient, syncEntitlement } from "../_shared/store.ts";
import { cancelSubscriptions, type CheckoutResult, openCheckout } from "../_shared/subscriptions.ts";

const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const STRIPE_PRICE_ID = Deno.env.get("STRIPE_PRICE_ID") ?? "";
const SITE_ORIGINS = (Deno.env.get("SITE_ORIGINS") ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", serverKey(Deno.env), {
  auth: { persistSession: false, autoRefreshToken: false },
});

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = SITE_ORIGINS.map((o) => {
    try {
      return new URL(o).origin;
    } catch {
      return "";
    }
  });
  return {
    "Access-Control-Allow-Origin": origin && allowed.includes(origin) ? origin : "null",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

const stripe = stripeClient(STRIPE_SECRET_KEY);

const PAYMENT_FAILED = "Your last Premium payment didn't go through. Update your card or cancel in your account first.";
const SALES_CLOSED = "Premium isn't on sale right now. Check back soon.";
const CHECKOUT_BUSY = "A checkout is already going through. Give it a minute, then try again.";

async function customerFor(userId: string, email: string | undefined, create: boolean): Promise<string | null> {
  const { data, error } = await admin.from("stripe_customers").select("customer_id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (data?.customer_id) {
    const id = data.customer_id as string;
    const customer = (await stripe("GET", `customers/${encodeURIComponent(id)}`)) as { deleted?: boolean };
    if (!customer.deleted) return id;
    // Stripe deletes a buyer, and ends their subscriptions, when they ask it
    // to erase their data. Forget the id, or nothing here would work again.
    const { error: forgetError } = await admin.from("stripe_customers").delete().eq("user_id", userId).eq("customer_id", id);
    if (forgetError) throw new Error(forgetError.message);
  }
  if (!create) return null;
  const params: Record<string, string> = { "metadata[user_id]": userId };
  if (email) params.email = email;
  const customer = (await stripe("POST", "customers", params)) as { id: string };
  const { error: insertError } = await admin
    .from("stripe_customers")
    .insert({ user_id: userId, customer_id: customer.id });
  if (insertError) {
    // Another request created one first: use that one.
    const again = await admin.from("stripe_customers").select("customer_id").eq("user_id", userId).single();
    if (again.error) throw new Error(insertError.message);
    return again.data.customer_id as string;
  }
  return customer.id;
}

/** Open a Checkout page while holding the player's checkout slot. */
async function checkoutFor(userId: string, customer: string, returnUrl: string): Promise<CheckoutResult> {
  const token = await claimCheckout(admin, userId);
  if (!token) return { kind: "busy" };
  let result: CheckoutResult;
  try {
    result = await openCheckout(stripe, {
      customer,
      userId,
      price: STRIPE_PRICE_ID,
      successUrl: withPremiumParam(returnUrl, "success"),
      cancelUrl: withPremiumParam(returnUrl, "cancelled"),
    });
  } catch (err) {
    await releaseCheckout(admin, userId, token);
    throw err;
  }
  const held = await releaseCheckout(admin, userId, token);
  if (!held && result.kind === "open" && result.created) {
    // Too slow: another request may have opened its own page since. Keep only one.
    await stripe("POST", `checkout/sessions/${encodeURIComponent(result.sessionId)}/expire`);
    return { kind: "busy" };
  }
  return result;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  if (!STRIPE_SECRET_KEY || !STRIPE_PRICE_ID || SITE_ORIGINS.length === 0) {
    console.error("billing: missing STRIPE_SECRET_KEY, STRIPE_PRICE_ID or SITE_ORIGINS");
    return json({ error: "Premium is not set up yet." }, 503, origin);
  }

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ error: "Sign in first." }, 401, origin);
  const user = auth.user;

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    body = typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return json({ error: "Bad request." }, 400, origin);
  }

  try {
    if (body.action === "checkout") {
      const returnUrl = allowedReturnUrl(body.returnUrl, SITE_ORIGINS);
      if (!returnUrl) return json({ error: "Bad return address." }, 400, origin);
      const customer = (await customerFor(user.id, user.email, true))!;
      const result = await checkoutFor(user.id, customer, returnUrl);
      if (result.kind === "open") return json({ url: result.url }, 200, origin);
      if (result.kind === "busy") return json({ error: CHECKOUT_BUSY }, 409, origin);
      if (result.kind === "closed") return json({ error: SALES_CLOSED }, 503, origin);
      // The app offered to sell what they already have: our copy was behind.
      await syncEntitlement(admin, stripe, customer, user.id);
      if (result.kind === "active") return json({ alreadyPremium: true }, 200, origin);
      return json({ error: PAYMENT_FAILED, paymentFailed: true }, 409, origin);
    }

    if (body.action === "portal") {
      const returnUrl = allowedReturnUrl(body.returnUrl, SITE_ORIGINS);
      if (!returnUrl) return json({ error: "Bad return address." }, 400, origin);
      const customer = await customerFor(user.id, user.email, false);
      if (!customer) return json({ error: "No subscription to manage." }, 404, origin);
      const session = (await stripe("POST", "billing_portal/sessions", { customer, return_url: returnUrl })) as {
        url: string;
      };
      return json({ url: session.url }, 200, origin);
    }

    if (body.action === "cancel-failed") {
      const customer = await customerFor(user.id, user.email, false);
      if (!customer) return json({ cancelled: 0 }, 200, origin);
      const cancelled = await cancelSubscriptions(stripe, customer, "failing");
      await syncEntitlement(admin, stripe, customer, user.id);
      return json({ cancelled }, 200, origin);
    }

    if (body.action === "cancel") {
      // Before account deletion: stop every subscription now, so a deleted
      // account is never charged again.
      const customer = await customerFor(user.id, user.email, false);
      if (!customer) return json({ cancelled: 0 }, 200, origin);
      // Holding the checkout slot, so no page can open behind the cancelling.
      const slot = await claimCheckout(admin, user.id);
      if (!slot) return json({ error: CHECKOUT_BUSY }, 409, origin);
      try {
        return json({ cancelled: await cancelSubscriptions(stripe, customer, "all") }, 200, origin);
      } finally {
        await releaseCheckout(admin, user.id, slot);
      }
    }

    return json({ error: "Unknown action." }, 400, origin);
  } catch (err) {
    console.error("billing:", err);
    return json({ error: "Billing is unavailable. Try again in a minute." }, 502, origin);
  }
});
