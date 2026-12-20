import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { allowedReturnUrl, entitlementFromSubscription, serverKey, verifyStripeSignature, withPremiumParam } from "./billing";

const USER = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

function subscription(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub_1AbC",
    object: "subscription",
    customer: "cus_9XyZ",
    status: "active",
    metadata: { user_id: USER },
    items: { object: "list", data: [{ id: "si_1", current_period_end: 1798761600 }] },
    ...overrides,
  };
}

describe("entitlementFromSubscription", () => {
  const now = new Date("2026-12-18T00:00:00Z");

  it("maps a current-API subscription (period end on the item)", () => {
    expect(entitlementFromSubscription(subscription(), now)).toEqual({
      user_id: USER,
      stripe_customer_id: "cus_9XyZ",
      stripe_subscription_id: "sub_1AbC",
      status: "active",
      current_period_end: "2027-01-01T00:00:00.000Z",
      updated_at: "2026-12-18T00:00:00.000Z",
    });
  });

  it("falls back to the subscription's own period end (older API versions)", () => {
    const row = entitlementFromSubscription(subscription({ items: undefined, current_period_end: 1798761600 }), now);
    expect(row?.current_period_end).toBe("2027-01-01T00:00:00.000Z");
  });

  it("accepts an expanded customer object", () => {
    expect(entitlementFromSubscription(subscription({ customer: { id: "cus_9XyZ" } }), now)?.stripe_customer_id).toBe(
      "cus_9XyZ",
    );
  });

  it("keeps cancelled subscriptions so Premium ends", () => {
    expect(entitlementFromSubscription(subscription({ status: "canceled" }), now)?.status).toBe("canceled");
  });

  it.each([
    ["not a subscription", { ...subscription(), object: "invoice" }],
    ["no user id", subscription({ metadata: {} })],
    ["bad user id", subscription({ metadata: { user_id: "admin" } })],
    ["unknown status", subscription({ status: "free_forever" })],
    ["bad customer", subscription({ customer: "someone" })],
    ["no period end", subscription({ items: { data: [] } })],
  ])("rejects %s", (_name, value) => {
    expect(entitlementFromSubscription(value, now)).toBeNull();
  });
});

describe("verifyStripeSignature", () => {
  const secret = "whsec_test_secret";
  const body = '{"id":"evt_1","type":"customer.subscription.updated"}';
  const t = 1_800_000_000;
  const sign = (payload: string, ts = t, key = secret) =>
    createHmac("sha256", key).update(`${ts}.${payload}`).digest("hex");

  it("accepts a valid signature", async () => {
    expect(await verifyStripeSignature(body, `t=${t},v1=${sign(body)}`, secret, { nowSeconds: t + 10 })).toBe(true);
  });

  it("accepts when any of several v1 signatures matches (secret rotation)", async () => {
    const header = `t=${t},v1=${sign(body, t, "whsec_old")},v1=${sign(body)}`;
    expect(await verifyStripeSignature(body, header, secret, { nowSeconds: t })).toBe(true);
  });

  it("rejects a changed body", async () => {
    expect(await verifyStripeSignature(`${body} `, `t=${t},v1=${sign(body)}`, secret, { nowSeconds: t })).toBe(false);
  });

  it("rejects the wrong secret", async () => {
    expect(await verifyStripeSignature(body, `t=${t},v1=${sign(body, t, "whsec_other")}`, secret, { nowSeconds: t })).toBe(
      false,
    );
  });

  it("rejects an old timestamp (replay)", async () => {
    expect(await verifyStripeSignature(body, `t=${t},v1=${sign(body)}`, secret, { nowSeconds: t + 301 })).toBe(false);
  });

  it.each([null, "", "garbage", `t=${t}`, `v1=abc`])("rejects a malformed header: %s", async (header) => {
    expect(await verifyStripeSignature(body, header, secret, { nowSeconds: t })).toBe(false);
  });
});

describe("allowedReturnUrl", () => {
  const origins = ["https://asunallc.github.io/asunagamer/", "http://localhost:3000"];

  it("allows pages on our sites", () => {
    expect(allowedReturnUrl("https://asunallc.github.io/asunagamer/play/?n=3&p=1", origins)).toBe(
      "https://asunallc.github.io/asunagamer/play/?n=3&p=1",
    );
    expect(allowedReturnUrl("http://localhost:3000/games/", origins)).toBe("http://localhost:3000/games/");
  });

  it("drops the fragment", () => {
    expect(allowedReturnUrl("http://localhost:3000/games/#x", origins)).toBe("http://localhost:3000/games/");
  });

  it.each([
    "https://evil.example/asunagamer/",
    "https://asunallc.github.io/other-repo/",
    "https://asunallc.github.io/asunagamer-evil/",
    "http://asunallc.github.io/asunagamer/",
    "javascript:alert(1)",
    "/play/",
    42,
  ])("rejects %s", (value) => {
    expect(allowedReturnUrl(value, origins)).toBeNull();
  });
});

describe("withPremiumParam", () => {
  it("adds the flag and keeps other parameters", () => {
    expect(withPremiumParam("http://localhost:3000/play/?n=3&p=1", "success")).toBe(
      "http://localhost:3000/play/?n=3&p=1&premium=success",
    );
  });
});

describe("serverKey", () => {
  const env = (vars: Record<string, string>) => ({ get: (name: string) => vars[name] });

  it("prefers the default new-style secret key", () => {
    expect(serverKey(env({ SUPABASE_SECRET_KEYS: '{"default":"sb_secret_a","other":"sb_secret_b"}', SUPABASE_SERVICE_ROLE_KEY: "legacy" }))).toBe("sb_secret_a");
  });

  it("takes any new-style key when there is no default", () => {
    expect(serverKey(env({ SUPABASE_SECRET_KEYS: '{"edge":"sb_secret_b"}' }))).toBe("sb_secret_b");
  });

  it("falls back to the legacy service role key", () => {
    expect(serverKey(env({ SUPABASE_SECRET_KEYS: "not json", SUPABASE_SERVICE_ROLE_KEY: "legacy" }))).toBe("legacy");
    expect(serverKey(env({ SUPABASE_SERVICE_ROLE_KEY: "legacy" }))).toBe("legacy");
    expect(serverKey(env({}))).toBe("");
  });
});
