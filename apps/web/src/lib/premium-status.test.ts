import { describe, expect, it } from "vitest";
import { parsePremiumStatus } from "./premium-status";

describe("parsePremiumStatus", () => {
  it("reads a staff grant", () => {
    expect(parsePremiumStatus({ premium: true, source: "staff" })).toEqual({ premium: true, source: "staff" });
  });

  it("reads a subscription with its period end", () => {
    expect(parsePremiumStatus({ premium: true, source: "subscription", periodEnd: "2027-01-07T12:01:24Z" })).toEqual({
      premium: true,
      source: "subscription",
      periodEnd: "2027-01-07T12:01:24Z",
    });
  });

  it("reads no Premium", () => {
    expect(parsePremiumStatus({ premium: false })).toEqual({ premium: false });
  });

  it("reads a failed payment, which never counts as Premium", () => {
    expect(parsePremiumStatus({ premium: false, paymentFailed: true })).toEqual({ premium: false, paymentFailed: true });
    expect(parsePremiumStatus({ premium: false, paymentFailed: "yes" })).toEqual({ premium: false });
  });

  it.each([
    null,
    undefined,
    "premium",
    true,
    [],
    {},
    { premium: "true", source: "staff" },
    { premium: true },
    { premium: true, source: "admin" },
    { premium: true, source: "subscription" },
    { premium: true, source: "subscription", periodEnd: 1767225600 },
    { premium: true, source: "subscription", periodEnd: "next month" },
    { premium: true, source: "subscription", periodEnd: "2027-13-45T99:99:99Z" },
  ])("treats a malformed reply as no Premium: %j", (value) => {
    expect(parsePremiumStatus(value)).toEqual({ premium: false });
  });
});
