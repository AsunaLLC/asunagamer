import { describe, expect, it } from "vitest";
import {
  monthlyAmount,
  nextCursor,
  parseCloudflare,
  parseDayRequest,
  parsePayMode,
  parseRangeDays,
  publicKey,
  readPayments,
  stripeKeyFor,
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

  it("takes one real day with a day number", () => {
    expect(parseDayRequest("2026-12-29", 6)).toEqual({ day: "2026-12-29", number: 6 });
    for (const [day, number] of [["2026-02-30", 6], ["2026-12-29T00:00", 6], [20261229, 6], ["2026-12-29", 0], ["2026-12-29", 1.5], ["2026-12-29", "6"]]) {
      expect(parseDayRequest(day, number)).toBeNull();
    }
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
      { status: "canceled", ended_at: 1000, items: { data: [item(300, "month")] } },
      { status: "canceled", ended_at: 999, items: { data: [item(300, "month")] } },
    ], 1000);
    expect(summary).toEqual({ active: 3, trialing: 1, pastDue: 1, mrr: { usd: 550 }, unpriced: 1, ended: 1 });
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
    expect(revenue.daily).toEqual([{ day: "2025-12-22", currency: "usd", cents: 600 }]);
  });

  it("keeps every day in several currencies, never added together", () => {
    const at = 1766400000;
    const paid = (currency: string, amount_paid: number, created: number) => ({ status: "paid", currency, amount_paid, created });
    const revenue = summarizeInvoices([paid("usd", 300, at + 86_400), paid("usd", 300, at), paid("eur", 291, at), paid("eur", 291, at)]);
    expect(revenue.paid).toEqual({ usd: 600, eur: 582 });
    expect(revenue.daily).toEqual([
      { day: "2025-12-22", currency: "eur", cents: 582 },
      { day: "2025-12-22", currency: "usd", cents: 300 },
      { day: "2025-12-23", currency: "usd", cents: 300 },
    ]);
  });

  it("follows list pages", () => {
    expect(nextCursor({ has_more: true, data: [{ id: "sub_1" }, { id: "sub_2" }] })).toBe("sub_2");
    expect(nextCursor({ has_more: false, data: [{ id: "sub_1" }] })).toBeNull();
  });
});

describe("live and test money", () => {
  // Built from parts so secret scanners don't take them for real keys.
  const key = (kind: string, mode: string) => `${kind}_${mode}_fixture`;
  const SANDBOX = key("sk", "test");
  const LIVE = key("rk", "live");
  const READ_ONLY = key("rk", "test");

  it("asks for live money unless told otherwise", () => {
    expect(parsePayMode(undefined)).toBe("live");
    expect(parsePayMode("test")).toBe("test");
    expect(parsePayMode("LIVE")).toBeNull();
    expect(parsePayMode(null)).toBeNull();
  });

  it.each([
    ["before the switch", { STRIPE_SECRET_KEY: SANDBOX }, null, SANDBOX],
    ["before the switch, with the test key ready", { STRIPE_SECRET_KEY: SANDBOX, STRIPE_TEST_SECRET_KEY: READ_ONLY }, null, READ_ONLY],
    ["after the switch, no test key", { STRIPE_SECRET_KEY: LIVE }, LIVE, null],
    ["after the switch", { STRIPE_SECRET_KEY: LIVE, STRIPE_TEST_SECRET_KEY: READ_ONLY }, LIVE, READ_ONLY],
    ["a live key stored as the test one", { STRIPE_SECRET_KEY: SANDBOX, STRIPE_TEST_SECRET_KEY: LIVE }, null, SANDBOX],
    ["a key that says neither", { STRIPE_SECRET_KEY: "live" }, null, null],
    ["no keys", {}, null, null],
  ] as [string, Record<string, string>, string | null, string | null][])("picks each mode's key: %s", (_when, vars, live, test) => {
    expect(stripeKeyFor("live", env(vars))).toBe(live);
    expect(stripeKeyFor("test", env(vars))).toBe(test);
  });

  const paid = (livemode: boolean, cents: number) => ({ livemode, status: "paid", currency: "usd", amount_paid: cents, created: 1766400000 });
  const since = new Date("2025-12-01T00:00:00Z");

  it("without a live key, says so and never asks Stripe", async () => {
    const asked: string[] = [];
    const list = async (_key: string, path: string) => (asked.push(path), [paid(false, 4200)]);
    const reply = await readPayments("live", since, env({ STRIPE_SECRET_KEY: SANDBOX }), list);
    const none = { ok: false, error: "Live payments aren't on yet." };
    expect(reply).toEqual({ mode: "live", subscriptions: none, revenue: none });
    expect(asked).toEqual([]);
  });

  it("after the switch, never shows live money as test money", async () => {
    const reply = await readPayments("test", since, env({ STRIPE_SECRET_KEY: LIVE }), async () => [paid(true, 300)]);
    expect(reply.mode).toBe("test");
    expect(reply.revenue).toMatchObject({ ok: false, error: expect.stringContaining("aren't connected") });
  });

  it("reads each mode with its own key and drops records of the other", async () => {
    const vars = env({ STRIPE_SECRET_KEY: LIVE, STRIPE_TEST_SECRET_KEY: READ_ONLY });
    const keys = new Set<string>();
    const list = async (k: string, path: string) => {
      keys.add(k);
      return path.startsWith("invoices") ? [paid(true, 300), paid(false, 4200), { ...paid(true, 999), livemode: undefined }] : [];
    };
    const live = await readPayments("live", since, vars, list);
    expect(live.revenue).toMatchObject({ ok: true, paid: { usd: 300 } });
    expect(live.subscriptions).toMatchObject({ ok: true, live: true });
    expect([...keys]).toEqual([LIVE]);
    keys.clear();
    const sandbox = await readPayments("test", since, vars, list);
    expect(sandbox.revenue).toMatchObject({ ok: true, paid: { usd: 4200 } });
    expect(sandbox.subscriptions).toMatchObject({ ok: true, live: false });
    expect([...keys]).toEqual([READ_ONLY]);
  });

  it("keeps one section when the other fails", async () => {
    const list = async (_key: string, path: string) => {
      if (path.startsWith("invoices")) throw new Error("Stripe invoices: no permission");
      return [];
    };
    const reply = await readPayments("live", since, env({ STRIPE_SECRET_KEY: LIVE }), list);
    expect(reply.subscriptions).toMatchObject({ ok: true, active: 0 });
    expect(reply.revenue).toEqual({ ok: false, error: "Stripe invoices: no permission" });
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
