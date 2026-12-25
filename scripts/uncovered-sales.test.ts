import { describe, expect, it } from "vitest";
import { type Call, cancelAndRefund, findSales, type Invoice, needsRefund, StripeError } from "./uncovered-sales";

const sale = (over: Partial<Invoice> = {}): Invoice => ({
  id: "in_1",
  created: 0,
  total: 300,
  currency: "usd",
  status: "paid",
  customer_address: { country: "CL" },
  automatic_tax: { liability: { type: "self" } },
  metadata: {},
  parent: { subscription_details: { subscription: "sub_1" } },
  payments: { data: [{ status: "paid", payment: { payment_intent: "pi_1" } }] },
  ...over,
});

function fake(invoice: Invoice, options: { status?: string; refundError?: StripeError } = {}) {
  const calls: string[] = [];
  const call: Call = async (method, path, params) => {
    if (method !== "GET") calls.push(`${method} ${path}`);
    if (path.startsWith("subscriptions/")) return { status: options.status ?? "active" };
    if (path === "refunds" && options.refundError) throw options.refundError;
    if (method === "POST" && path === "invoices/in_1") invoice.metadata.uncovered_sale = params!["metadata[uncovered_sale]"]!;
    return invoice;
  };
  return { call, calls };
}

describe("needsRefund", () => {
  it.each<[string, Partial<Invoice>, boolean]>([
    ["the tax is ours", {}, true],
    ["nobody is named as liable", { automatic_tax: { liability: null } }, true],
    ["Stripe has the tax", { automatic_tax: { liability: { type: "stripe" } } }, false],
    ["it was free", { total: 0 }, false],
    ["it's already refunded", { metadata: { uncovered_sale: "refunded" } }, false],
  ])("when %s", (_, over, expected) => {
    expect(needsRefund(sale(over))).toBe(expected);
  });
});

it("finds sales on every page", async () => {
  const call: Call = async (_, path) =>
    path.includes("starting_after=in_1") ? { data: [sale({ id: "in_2" })], has_more: false } : { data: [sale()], has_more: true };
  expect((await findSales(call, 0)).map((s) => s.id)).toEqual(["in_1", "in_2"]);
});

describe("cancelAndRefund", () => {
  it("cancels before it refunds, then takes the sale off the list", async () => {
    const invoice = sale();
    const { call, calls } = fake(invoice);
    expect(await cancelAndRefund(call, "in_1")).toBe("refunded");
    expect(calls).toEqual(["DELETE subscriptions/sub_1", "POST refunds", "POST invoices/in_1"]);
    expect(needsRefund(invoice)).toBe(false);
  });

  it("keeps the sale on the list when the key may not refund", async () => {
    const invoice = sale();
    const { call, calls } = fake(invoice, { refundError: new StripeError("Permission denied", "more_permissions_required") });
    expect(await cancelAndRefund(call, "in_1")).toBe("refund-by-hand");
    expect(calls[0]).toBe("DELETE subscriptions/sub_1");
    expect(needsRefund(invoice)).toBe(true);
  });

  it("finishes a sale that was already cancelled and refunded in the Dashboard", async () => {
    const invoice = sale();
    const refundError = new StripeError("already refunded", "charge_already_refunded");
    const { call, calls } = fake(invoice, { status: "canceled", refundError });
    expect(await cancelAndRefund(call, "in_1")).toBe("refunded");
    expect(calls).toEqual(["POST refunds", "POST invoices/in_1"]);
  });

  it("refuses a sale whose tax Stripe handles", async () => {
    const { call, calls } = fake(sale({ automatic_tax: { liability: { type: "stripe" } } }));
    await expect(cancelAndRefund(call, "in_1")).rejects.toThrow("isn't a paid sale");
    expect(calls).toEqual([]);
  });
});
