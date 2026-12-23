/**
 * Premium status as the `premium_status()` database function reports it.
 * DOM-free so it can be unit tested and reused by the future app.
 */

export type PremiumSource = "staff" | "subscription";

export type PremiumStatus =
  /** `paymentFailed`: still subscribed, but the payment is failing, so there is one to fix or cancel. */
  | { premium: false; paymentFailed?: true }
  | { premium: true; source: "staff" }
  | { premium: true; source: "subscription"; periodEnd: string };

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

/**
 * Validate a `premium_status()` reply. Anything unexpected reads as no
 * Premium: a malformed answer must never unlock past days.
 */
export function parsePremiumStatus(value: unknown): PremiumStatus {
  if (typeof value !== "object" || value === null) return { premium: false };
  const v = value as Record<string, unknown>;
  if (v.premium !== true) return v.paymentFailed === true ? { premium: false, paymentFailed: true } : { premium: false };
  if (v.source === "staff") return { premium: true, source: "staff" };
  if (v.source === "subscription" && typeof v.periodEnd === "string" && ISO_UTC.test(v.periodEnd)) {
    if (Number.isNaN(Date.parse(v.periodEnd))) return { premium: false };
    return { premium: true, source: "subscription", periodEnd: v.periodEnd };
  }
  return { premium: false };
}
