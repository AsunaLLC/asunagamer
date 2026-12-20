import { describe, expect, it } from "vitest";
import { stripePageUrl } from "./billing";

describe("stripePageUrl", () => {
  it("allows Stripe Checkout and the customer portal", () => {
    expect(stripePageUrl("https://checkout.stripe.com/c/pay/cs_test_123")).toBe("https://checkout.stripe.com/c/pay/cs_test_123");
    expect(stripePageUrl("https://billing.stripe.com/p/session/test_123")).toBe("https://billing.stripe.com/p/session/test_123");
  });

  it.each([
    "http://checkout.stripe.com/c/pay/cs_test_123",
    "https://checkout.stripe.com.evil.example/",
    "https://evil.example/?checkout.stripe.com",
    "javascript:alert(1)",
    "/play/",
    null,
    42,
  ])("rejects %s", (value) => {
    expect(stripePageUrl(value)).toBeNull();
  });
});
