// Sign in on staging.purrhaps.io with the Cloudflare Access login that already
// guards it, so devs don't sign in twice. Deployed to both projects, but it
// only works where ACCESS_* is set (staging).
//
//   POST { token: <the Access login token, from /api/access-token> } -> { tokenHash }
//
// The token is verified here against the Access team's public keys (signature,
// issuer, audience = this Access application, expiry). Its email must already
// have a Purrhaps account: this never creates one. The reply is a one-time
// magic-link hash the page trades for a session (auth.verifyOtp).
//
// Secrets: ACCESS_TEAM_DOMAIN (e.g. purrhaps.cloudflareaccess.com), ACCESS_AUD
// (the Access application's Audience tag), SITE_ORIGINS.

import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";
import { serverKey } from "../_shared/billing.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const TEAM = (Deno.env.get("ACCESS_TEAM_DOMAIN") ?? "").replace(/^https?:\/\//, "").replace(/\/+$/, "");
const AUD = Deno.env.get("ACCESS_AUD") ?? "";
const SITE_ORIGINS = (Deno.env.get("SITE_ORIGINS") ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const admin = createClient(SUPABASE_URL, serverKey(Deno.env), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const keys = TEAM ? createRemoteJWKSet(new URL(`https://${TEAM}/cdn-cgi/access/certs`)) : null;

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
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  if (!keys || !AUD) return json({ error: "Access sign-in isn't set up here." }, 404, origin);

  let token = "";
  try {
    const body = await req.json();
    if (typeof body?.token === "string" && body.token.length < 8192) token = body.token;
  } catch {
    // Falls through to the 400 below.
  }
  if (!token) return json({ error: "No Access token." }, 400, origin);

  let email = "";
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: `https://${TEAM}`, audience: AUD });
    if (typeof payload.email === "string") email = payload.email.trim().toLowerCase();
  } catch {
    return json({ error: "That Access login isn't valid." }, 401, origin);
  }
  if (!email) return json({ error: "That Access login has no email." }, 401, origin);

  const { data: exists, error: existsError } = await admin.rpc("account_exists", { p_email: email });
  if (existsError) {
    console.error("access-session:", existsError);
    return json({ error: "Could not sign in." }, 502, origin);
  }
  if (exists !== true) return json({ error: "No Purrhaps account for this email yet." }, 404, origin);

  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) {
    console.error("access-session:", error);
    return json({ error: "Could not sign in." }, 502, origin);
  }
  return json({ tokenHash }, 200, origin);
});
