import { describe, expect, it } from "vitest";
import {
  monthlyAmount,
  nextCursor,
  parseCloudflare,
  parseRangeDays,
  publicKey,
  summarizeInvoices,
  summarizeSubscriptions,
  tokenIssuer,
  utcRange,
} from "./insights";

const env = (vars: Record<string, string>) => ({ get: (k: string) => vars[k] });

describe("ranges", () => {
  it("accepts only the dashboard's ranges", () => {
    expect(parseRangeDays(7)).toBe(7);
    expect(parseRangeDays(90)).toBe(90);
    expect(parseRangeDays(31)).toBeNull();
    expect(parseRangeDays("7")).toBeNull();
  });

  it("counts today in the range", () => {
    expect(utcRange(7, new Date("2026-12-23T05:00:00Z"))).toMatchObject({ from: "2026-12-17", to: "2026-12-23" });
  });
});

describe("parseCloudflare", () => {
  const group = (key: string, value: string, visits: number, count: number) => ({ count, sum: { visits }, dimensions: { [key]: value } });

  it("keeps visits and page views per day and per dimension", () => {
    const traffic = parseCloudflare({
      data: {
        viewer: {
          accounts: [
            {
              daily: [group("date", "2026-12-22", 10, 30), group("date", "2026-12-23", 4, 9)],
              referrers: [group("refererHost", "t.co", 3, 3), group("refererHost", "<script>", 1, 1)],
              countries: [group("countryName", "US", 8, 20)],
              paths: [group("requestPath", "/play/", 5, 12)],
              devices: [group("deviceType", "mobile", 9, 22)],
            },
          ],
        },
      },
      errors: null,
    });
    expect(traffic.daily).toEqual([
      { day: "2026-12-22", visits: 10, pageViews: 30 },
      { day: "2026-12-23", visits: 4, pageViews: 9 },
    ]);
    expect(traffic.referrers.map((r) => r.name)).toEqual(["t.co", ""]);
    expect(traffic.paths[0]).toEqual({ name: "/play/", visits: 5, pageViews: 12 });
  });

  it("throws on an error reply or a missing account", () => {
    expect(() => parseCloudflare({ data: null, errors: [{ message: "not authorized" }] })).toThrow("not authorized");
    expect(() => parseCloudflare({ data: { viewer: { accounts: [] } } })).toThrow("account not found");
  });
});

describe("Stripe", () => {
  const item = (unit: number, interval: string, extra: Record<string, unknown> = {}) => ({
    quantity: 1,
    price: { unit_amount: unit, currency: "USD", recurring: { interval, interval_count: 1 } },
    ...extra,
  });

  it("turns any interval into a monthly amount", () => {
    expect(monthlyAmount(item(300, "month"))).toEqual({ cents: 300, currency: "usd" });
    expect(monthlyAmount(item(3000, "year"))?.cents).toBe(250);
    expect(monthlyAmount(item(300, "month", { quantity: 2 }))?.cents).toBe(600);
    expect(monthlyAmount({ price: { unit_amount: 300, currency: "usd" } })).toBeNull();
  });

  it("sums MRR from active subscriptions only and counts the rest", () => {
    const summary = summarizeSubscriptions([
      { status: "active", items: { data: [item(300, "month")] } },
      { status: "active", items: { data: [item(3000, "year")] } },
      { status: "active", items: { data: [] } },
      { status: "trialing", items: { data: [item(300, "month")] } },
      { status: "past_due", items: { data: [item(300, "month")] } },
      { status: "canceled", items: { data: [item(300, "month")] } },
    ]);
    expect(summary).toEqual({ active: 3, trialing: 1, pastDue: 1, mrr: { usd: 550 }, unpriced: 1 });
  });

  it("sums paid invoices by currency and day", () => {
    const revenue = summarizeInvoices([
      { status: "paid", currency: "usd", amount_paid: 300, status_transitions: { paid_at: 1766400000 } },
      { status: "paid", currency: "usd", amount_paid: 300, created: 1766400000 },
      { status: "paid", currency: "usd", amount_paid: 0 },
      { status: "open", currency: "usd", amount_paid: 300 },
    ]);
    expect(revenue.paid).toEqual({ usd: 600 });
    expect(revenue.invoices).toBe(2);
    expect(revenue.daily).toEqual([{ day: "2025-12-22", cents: 600 }]);
  });

  it("follows list pages", () => {
    expect(nextCursor({ has_more: true, data: [{ id: "sub_1" }, { id: "sub_2" }] })).toBe("sub_2");
    expect(nextCursor({ has_more: false, data: [{ id: "sub_1" }] })).toBeNull();
  });
});

describe("publicKey", () => {
  it("prefers the default publishable key, then the legacy anon key", () => {
    expect(publicKey(env({ SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_a"}' }))).toBe("sb_publishable_a");
    expect(publicKey(env({ SUPABASE_ANON_KEY: "anon" }))).toBe("anon");
  });
});

describe("tokenIssuer", () => {
  const jwt = (claims: object) =>
    ["e30", Buffer.from(JSON.stringify(claims)).toString("base64url"), "sig"].join(".");

  it("reads iss from a JWT payload, base64url and unpadded", () => {
    expect(tokenIssuer(jwt({ iss: "https://abc.supabase.co/auth/v1", sub: "x?>" }))).toBe("https://abc.supabase.co/auth/v1");
  });

  it("is null for anything that isn't a JWT with a string iss", () => {
    expect(tokenIssuer("")).toBeNull();
    expect(tokenIssuer("sb_publishable_abc")).toBeNull();
    expect(tokenIssuer("a.%%%.c")).toBeNull();
    expect(tokenIssuer(jwt({ iss: 3 }))).toBeNull();
  });
});
