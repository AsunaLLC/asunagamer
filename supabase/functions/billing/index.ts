// Purrhaps Premium billing, called by the web app with the player's session.
//
//   POST { action: "checkout", returnUrl }  -> { url } of a Stripe Checkout page
//   POST { action: "portal", returnUrl }    -> { url } of the Stripe customer portal
//   POST { action: "cancel" }               -> { cancelled: n }, before account deletion
//
// Secrets (supabase secrets set): STRIPE_SECRET_KEY, STRIPE_PRICE_ID,
// SITE_ORIGINS (comma-separated, e.g. "https://purrhaps.io/,https://staging.purrhaps.io/,http://localhost:3000").
// SUPABASE_URL and SUPABASE_SECRET_KEYS (or the legacy service role key) come from the platform.

import { createClient } from "npm:@supabase/supabase-js@2";
import { allowedReturnUrl, formEncode, withPremiumParam, serverKey } from "../_shared/billing.ts";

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

async function stripe(method: "GET" | "POST" | "DELETE", path: string, params?: Record<string, string>) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${STRIPE_SECRET_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params && method !== "GET" ? formEncode(params) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Stripe ${path}: ${data?.error?.message ?? res.status}`);
  return data;
}

async function customerFor(userId: string, email: string | undefined, create: boolean): Promise<string | null> {
  const { data, error } = await admin.from("stripe_customers").select("customer_id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (data?.customer_id) return data.customer_id as string;
  if (!create) return null;
  const params: Record<string, string> = { "metadata[user_id]": userId };
  if (email) params.email = email;
  const customer = await stripe("POST", "customers", params);
  const { error: insertError } = await admin
    .from("stripe_customers")
    .insert({ user_id: userId, customer_id: customer.id });
  if (insertError) {
    // Another request created one first: use that one.
    const again = await admin.from("stripe_customers").select("customer_id").eq("user_id", userId).single();
    if (again.error) throw new Error(insertError.message);
    return again.data.customer_id as string;
  }
  return customer.id as string;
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
      const { data: premium } = await admin
        .from("entitlements")
        .select("status, current_period_end")
        .eq("user_id", user.id)
        .maybeSingle();
      if (
        premium &&
        ["active", "trialing"].includes(premium.status as string) &&
        new Date(premium.current_period_end as string) > new Date()
      ) {
        return json({ alreadyPremium: true }, 200, origin);
      }
      const customer = await customerFor(user.id, user.email, true);
      const session = await stripe("POST", "checkout/sessions", {
        mode: "subscription",
        customer: customer!,
        client_reference_id: user.id,
        "line_items[0][price]": STRIPE_PRICE_ID,
        "line_items[0][quantity]": "1",
        "subscription_data[metadata][user_id]": user.id,
        success_url: withPremiumParam(returnUrl, "success"),
        cancel_url: withPremiumParam(returnUrl, "cancelled"),
      });
      return json({ url: session.url }, 200, origin);
    }

    if (body.action === "portal") {
      const returnUrl = allowedReturnUrl(body.returnUrl, SITE_ORIGINS);
      if (!returnUrl) return json({ error: "Bad return address." }, 400, origin);
      const customer = await customerFor(user.id, user.email, false);
      if (!customer) return json({ error: "No subscription to manage." }, 404, origin);
      const session = await stripe("POST", "billing_portal/sessions", { customer, return_url: returnUrl });
      return json({ url: session.url }, 200, origin);
    }

    if (body.action === "cancel") {
      // Before account deletion: stop every subscription now, so a deleted
      // account is never charged again.
      const customer = await customerFor(user.id, user.email, false);
      if (!customer) return json({ cancelled: 0 }, 200, origin);
      const list = await stripe("GET", `subscriptions?customer=${encodeURIComponent(customer)}&status=all&limit=100`);
      let cancelled = 0;
      for (const sub of list.data as { id: string; status: string }[]) {
        if (["canceled", "incomplete_expired"].includes(sub.status)) continue;
        await stripe("DELETE", `subscriptions/${encodeURIComponent(sub.id)}`);
        cancelled++;
      }
      return json({ cancelled }, 200, origin);
    }

    return json({ error: "Unknown action." }, 400, origin);
  } catch (err) {
    console.error("billing:", err);
    return json({ error: "Billing is unavailable. Try again in a minute." }, 502, origin);
  }
});
