/**
 * Billing logic shared by the `billing` and `stripe-webhook` Edge Functions.
 * Web APIs only (fetch-free, crypto.subtle), no Deno globals, so it runs
 * under Deno in production and under Vitest in `pnpm check`.
 */

export const SUBSCRIPTION_STATUSES = [
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "canceled",
  "incomplete",
  "incomplete_expired",
  "paused",
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** A row for public.entitlements, built from a Stripe subscription. */
export interface EntitlementRow {
  user_id: string;
  stripe_customer_id: string;
  stripe_subscription_id: string;
  status: SubscriptionStatus;
  current_period_end: string;
  updated_at: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STRIPE_ID = (prefix: string) => new RegExp(`^${prefix}_[A-Za-z0-9]+$`);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Map a Stripe subscription object to an entitlement row. The player comes
 * from `metadata.user_id`, set by our checkout. Null when the object is not
 * one of ours or is malformed.
 *
 * The billing period end lives on the subscription item in current API
 * versions and on the subscription itself in older ones; take either.
 */
export function entitlementFromSubscription(sub: unknown, now: Date = new Date()): EntitlementRow | null {
  if (!isRecord(sub) || sub.object !== "subscription") return null;
  const id = sub.id;
  const customer = typeof sub.customer === "string" ? sub.customer : isRecord(sub.customer) ? sub.customer.id : null;
  const userId = isRecord(sub.metadata) ? sub.metadata.user_id : null;
  const status = sub.status;
  if (typeof id !== "string" || !STRIPE_ID("sub").test(id)) return null;
  if (typeof customer !== "string" || !STRIPE_ID("cus").test(customer)) return null;
  if (typeof userId !== "string" || !UUID.test(userId)) return null;
  if (typeof status !== "string" || !(SUBSCRIPTION_STATUSES as readonly string[]).includes(status)) return null;

  let periodEnd: unknown = sub.current_period_end;
  const items = isRecord(sub.items) && Array.isArray(sub.items.data) ? sub.items.data : [];
  const itemEnds = items
    .map((item: unknown) => (isRecord(item) ? item.current_period_end : undefined))
    .filter((v): v is number => typeof v === "number");
  if (itemEnds.length > 0) periodEnd = Math.min(...itemEnds);
  if (typeof periodEnd !== "number" || !Number.isFinite(periodEnd) || periodEnd <= 0) return null;

  return {
    user_id: userId,
    stripe_customer_id: customer,
    stripe_subscription_id: id,
    status: status as SubscriptionStatus,
    current_period_end: new Date(periodEnd * 1000).toISOString(),
    updated_at: now.toISOString(),
  };
}

/** Encode Stripe API parameters (nested keys already flattened, e.g. `line_items[0][price]`). */
export function formEncode(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Check a `Stripe-Signature` header: an HMAC-SHA256 of `<t>.<raw body>` with
 * the endpoint's signing secret, signed no more than `toleranceSeconds` ago.
 */
export async function verifyStripeSignature(
  payload: string,
  header: string | null,
  secret: string,
  options: { toleranceSeconds?: number; nowSeconds?: number } = {},
): Promise<boolean> {
  if (!header || !secret) return false;
  const tolerance = options.toleranceSeconds ?? 300;
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  let timestamp: number | null = null;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const [key, value] = part.split("=", 2);
    if (key === "t" && value && /^\d+$/.test(value)) timestamp = Number(value);
    else if (key === "v1" && value) signatures.push(value);
  }
  if (timestamp === null || signatures.length === 0) return false;
  if (Math.abs(now - timestamp) > tolerance) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expected = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${payload}`)));
  return signatures.some((s) => timingSafeEqual(s, expected));
}

/**
 * Where Stripe may send the player back to: only a page on one of our own
 * sites. Returns the cleaned URL, or null.
 */
export function allowedReturnUrl(value: unknown, allowedOrigins: readonly string[]): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  for (const allowed of allowedOrigins) {
    let base: URL;
    try {
      base = new URL(allowed);
    } catch {
      continue;
    }
    const basePath = base.pathname.endsWith("/") ? base.pathname : `${base.pathname}/`;
    if (url.origin === base.origin && (url.pathname === base.pathname || url.pathname.startsWith(basePath))) {
      url.hash = "";
      return url.toString();
    }
  }
  return null;
}

/** Add `premium=<value>` to a return URL, keeping its other parameters. */
export function withPremiumParam(url: string, value: "success" | "cancelled"): string {
  const u = new URL(url);
  u.searchParams.set("premium", value);
  return u.toString();
}

/** The project's server key: the new-style secret key, or the legacy service role key. */
export function serverKey(env: { get(name: string): string | undefined }): string {
  const keys = env.get("SUPABASE_SECRET_KEYS");
  if (keys) {
    try {
      const parsed: unknown = JSON.parse(keys);
      if (typeof parsed === "object" && parsed !== null) {
        const values = Object.values(parsed as Record<string, unknown>).filter((v): v is string => typeof v === "string");
        const preferred = (parsed as Record<string, unknown>).default;
        if (typeof preferred === "string" && preferred) return preferred;
        if (values[0]) return values[0];
      }
    } catch {
      // Fall through to the legacy key.
    }
  }
  return env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}
