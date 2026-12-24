import { describe, expect, it } from "vitest";
import type { SubscriptionStatus } from "./billing";
import {
  cancelSubscriptions,
  currentEntitlement,
  endExtraSubscriptions,
  openCheckout,
  settledSubscriptions,
  type StripeCall,
} from "./subscriptions";

const USER = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const OPTIONS = {
  customer: "cus_1",
  userId: USER,
  price: "price_1",
  successUrl: "https://purrhaps.io/?premium=success",
  cancelUrl: "https://purrhaps.io/?premium=cancelled",
};

interface Page {
  id: string;
  status: string;
  url: string | null;
  success_url: string;
  metadata: Record<string, string>;
  managed_payments: { enabled: boolean };
}
interface Sub { id: string; status: SubscriptionStatus; created: number; cancel_at: number | null; credited?: boolean }
interface Invoice { id: string; subscription: string; status: string }

/** Just enough of Stripe: one customer's subscriptions, Checkout pages and invoices. */
function fakeStripe(start: { subs?: SubscriptionStatus[]; pages?: Partial<Page>[]; invoices?: Invoice[] } = {}) {
  const subs: Sub[] = (start.subs ?? []).map((status, i) => ({
    id: `sub_${i}`,
    object: "subscription",
    customer: "cus_1",
    status,
    created: i,
    cancel_at: null,
    metadata: { user_id: USER },
    current_period_end: 1798761600,
  }));
  const pages: Page[] = (start.pages ?? []).map((page, i) => ({
    id: `cs_${i}`,
    status: "open",
    url: `https://checkout.stripe.com/${i}`,
    success_url: OPTIONS.successUrl,
    metadata: { price: OPTIONS.price },
    managed_payments: { enabled: true },
    ...page,
  }));
  const invoices = start.invoices ?? [];
  /** Runs once, just before the first call whose "METHOD path" starts with `at`. */
  let interrupt: { at: string; run(): void } | null = null;

  const find = <T extends { id: string }>(list: T[], id: string | undefined): T => {
    const item = list.find((x) => x.id === id);
    if (!item) throw new Error(`No such ${id}`);
    return item;
  };
  const call: StripeCall = async (method, path, params) => {
    if (interrupt && `${method} ${path}`.startsWith(interrupt.at)) {
      const { run } = interrupt;
      interrupt = null;
      run();
    }
    const [route = "", query = ""] = path.split("?");
    const search = new URLSearchParams(query);
    const parts = route.split("/");
    if (route === "subscriptions") return { data: subs.map((s) => ({ ...s })), has_more: false };
    if (parts[0] === "subscriptions") {
      const sub = find(subs, parts[1]);
      if (method === "DELETE") {
        if (["canceled", "incomplete_expired"].includes(sub.status)) throw new Error("already ended");
        sub.credited = params?.prorate === "true";
        sub.status = sub.status === "incomplete" ? "incomplete_expired" : "canceled";
      }
      return { ...sub };
    }
    if (route === "checkout/sessions" && method === "GET") return { data: pages.filter((p) => p.status === "open"), has_more: false };
    if (route === "checkout/sessions") {
      const page: Page = {
        id: `cs_${pages.length}`,
        status: "open",
        url: `https://checkout.stripe.com/${pages.length}`,
        success_url: params!.success_url!,
        metadata: { price: params!["metadata[price]"]! },
        managed_payments: { enabled: params!["managed_payments[enabled]"] === "true" },
      };
      pages.push(page);
      return page;
    }
    if (parts[0] === "checkout") {
      const page = find(pages, parts[2]);
      if (parts[3] === "expire") {
        if (page.status !== "open") throw new Error("not open");
        page.status = "expired";
      }
      return { ...page };
    }
    if (route === "invoices") {
      return { data: invoices.filter((i) => i.subscription === search.get("subscription") && i.status === "open"), has_more: false };
    }
    if (parts[0] === "invoices") {
      const invoice = find(invoices, parts[1]);
      if (parts[2] === "void") {
        if (invoice.status !== "open") throw new Error("not open");
        invoice.status = "void";
      }
      return { ...invoice };
    }
    throw new Error(`Unexpected ${method} ${path}`);
  };
  return {
    call,
    subs,
    pages,
    invoices,
    open: () => pages.filter((p) => p.status === "open").length,
    before(at: string, run: () => void) {
      interrupt = { at, run };
    },
  };
}

describe("openCheckout", () => {
  it.each<[SubscriptionStatus[], string]>([
    [["active"], "active"],
    [["trialing"], "active"],
    [["past_due"], "payment-failed"],
    [["unpaid"], "payment-failed"],
    [["paused"], "payment-failed"],
    // A newer, ended subscription doesn't hide the one still running.
    [["past_due", "canceled"], "payment-failed"],
    [["active", "incomplete"], "active"],
  ])("refuses a second subscription beside %j and closes pages left open", async (subs, kind) => {
    const stripe = fakeStripe({ subs, pages: [{}] });
    expect(await openCheckout(stripe.call, OPTIONS)).toEqual({ kind });
    expect(stripe.open()).toBe(0);
  });

  it.each<[SubscriptionStatus[]]>([[[]], [["canceled"]], [["incomplete_expired", "canceled"]]])(
    "sells to a player whose subscriptions all ended: %j",
    async (subs) => {
      const stripe = fakeStripe({ subs });
      expect(await openCheckout(stripe.call, OPTIONS)).toMatchObject({ kind: "open", created: true });
    },
  );

  it("gives the same page to a second request, and closes any other", async () => {
    const stripe = fakeStripe();
    const first = await openCheckout(stripe.call, OPTIONS);
    const second = await openCheckout(stripe.call, OPTIONS);
    expect(second).toEqual({ ...first, created: false });
    const elsewhere = await openCheckout(stripe.call, { ...OPTIONS, successUrl: "https://purrhaps.io/games/?premium=success" });
    expect(elsewhere).toMatchObject({ kind: "open", created: true });
    expect(stripe.open()).toBe(1);
  });

  it("doesn't reuse a page selling another price", async () => {
    const stripe = fakeStripe({ pages: [{ metadata: { price: "price_old" } }] });
    expect(await openCheckout(stripe.call, OPTIONS)).toMatchObject({ created: true });
    expect(stripe.open()).toBe(1);
  });

  it("sells only through Managed Payments, never through an older page without it", async () => {
    const stripe = fakeStripe({ pages: [{ managed_payments: { enabled: false } }] });
    expect(await openCheckout(stripe.call, OPTIONS)).toMatchObject({ created: true });
    expect(stripe.pages.filter((p) => p.status === "open").map((p) => p.managed_payments.enabled)).toEqual([true]);
  });

  it("says sales are closed when the price is turned off, and passes other errors on", async () => {
    const failing = (message: string): StripeCall => {
      const stripe = fakeStripe();
      return async (method, path, params) => {
        if (method === "POST" && path === "checkout/sessions") throw new Error(`Stripe ${path}: ${message}`);
        return stripe.call(method, path, params);
      };
    };
    const off = "The price specified is inactive. This field only accepts active prices.";
    expect(await openCheckout(failing(off), OPTIONS)).toEqual({ kind: "closed" });
    await expect(openCheckout(failing("No such price"), OPTIONS)).rejects.toThrow("No such price");
  });

  it("opens nothing when another page is paid while it looks", async () => {
    const stripe = fakeStripe({ pages: [{ success_url: "https://purrhaps.io/play/?premium=success" }] });
    stripe.before("POST checkout/sessions/cs_0/expire", () => {
      stripe.pages[0]!.status = "complete";
      stripe.subs.push({ id: "sub_new", status: "active", created: 9, cancel_at: null });
    });
    expect(await openCheckout(stripe.call, OPTIONS)).toEqual({ kind: "busy" });
    expect(await openCheckout(stripe.call, OPTIONS)).toEqual({ kind: "active" });
    expect(stripe.pages).toHaveLength(1);
  });

  it("drops an unfinished first payment before starting over", async () => {
    const stripe = fakeStripe({ subs: ["incomplete"], pages: [{}] });
    expect(await openCheckout(stripe.call, OPTIONS)).toMatchObject({ kind: "open", created: true });
    expect(stripe.subs[0]!.status).toBe("incomplete_expired");
    expect(stripe.open()).toBe(1);
  });
});

const owed = (): Invoice[] => [
  { id: "in_0", subscription: "sub_0", status: "open" },
  { id: "in_1", subscription: "sub_0", status: "paid" },
];

describe("cancelSubscriptions", () => {
  it("ends a failing subscription and voids what it owes", async () => {
    const stripe = fakeStripe({ subs: ["past_due"], invoices: owed() });
    expect(await cancelSubscriptions(stripe.call, "cus_1", "failing")).toBe(1);
    expect(stripe.subs[0]!.status).toBe("canceled");
    expect(stripe.invoices.map((i) => i.status)).toEqual(["void", "paid"]);
  });

  it("leaves a subscription whose payment has gone through", async () => {
    const stripe = fakeStripe({ subs: ["active"] });
    expect(await cancelSubscriptions(stripe.call, "cus_1", "failing")).toBe(0);
    expect(stripe.subs[0]!.status).toBe("active");
  });

  it("is safe to repeat, and to race another cancel", async () => {
    const stripe = fakeStripe({ subs: ["past_due"], invoices: owed() });
    stripe.before("DELETE subscriptions/sub_0", () => (stripe.subs[0]!.status = "canceled"));
    await cancelSubscriptions(stripe.call, "cus_1", "failing");
    expect(stripe.invoices[0]!.status).toBe("void");
    stripe.invoices[0]!.status = "open";
    stripe.before("POST invoices/in_0/void", () => (stripe.invoices[0]!.status = "void"));
    expect(await cancelSubscriptions(stripe.call, "cus_1", "failing")).toBe(0);
  });

  it("closes open pages and every subscription when the account goes", async () => {
    const stripe = fakeStripe({ subs: ["active", "canceled", "incomplete"], pages: [{}, {}] });
    expect(await cancelSubscriptions(stripe.call, "cus_1", "all")).toBe(2);
    expect(stripe.subs.map((s) => s.status)).toEqual(["canceled", "canceled", "incomplete_expired"]);
    expect(stripe.open()).toBe(0);
  });
});

describe("settledSubscriptions", () => {
  it.each<[SubscriptionStatus, number | null, SubscriptionStatus, string]>([
    // Cancelled on Stripe's page while a payment was owed: nothing more is charged.
    ["past_due", 1798761600, "canceled", "void"],
    // Still wants Premium, so Stripe keeps trying the card.
    ["past_due", null, "past_due", "open"],
    // Paid up and cancelled: Premium lasts until the end date.
    ["active", 1798761600, "active", "open"],
  ])("%s with end date %s becomes %s", async (status, cancelAt, after, invoice) => {
    const stripe = fakeStripe({ subs: [status], invoices: owed() });
    stripe.subs[0]!.cancel_at = cancelAt;
    expect((await settledSubscriptions(stripe.call, "cus_1")).map((sub) => sub.status)).toEqual([after]);
    expect(stripe.invoices[0]!.status).toBe(invoice);
  });
});

describe("endExtraSubscriptions", () => {
  const run = async (subs: SubscriptionStatus[], user = USER) => {
    const stripe = fakeStripe({ subs, invoices: [{ id: "in_0", subscription: "sub_0", status: "open" }] });
    return { ended: await endExtraSubscriptions(stripe.call, "cus_1", user), stripe };
  };

  it("keeps the first of two paid ones and credits what the second paid", async () => {
    const { ended, stripe } = await run(["active", "active"]);
    expect(ended).toEqual(["sub_1"]);
    expect(stripe.subs.map((s) => s.status)).toEqual(["active", "canceled"]);
    expect(stripe.subs[1]!.credited).toBe(true);
  });

  it("keeps the paid one over a failing one, whose debt is dropped without credit", async () => {
    const { ended, stripe } = await run(["past_due", "active"]);
    expect(ended).toEqual(["sub_0"]);
    expect(stripe.subs[0]!.credited).toBe(false);
    expect(stripe.invoices[0]!.status).toBe("void");
  });

  it("leaves a single subscription, ended ones and another player's alone", async () => {
    expect((await run(["past_due", "canceled", "incomplete"])).ended).toEqual([]);
    expect((await run(["active", "active"], "00000000-0000-4000-8000-000000000000")).ended).toEqual([]);
  });
});

describe("currentEntitlement", () => {
  const sub = (id: string, status: SubscriptionStatus, created: number, user = USER) => ({
    id: `sub_${id}`,
    object: "subscription",
    customer: "cus_1",
    status,
    created,
    cancel_at: null,
    metadata: { user_id: user },
    current_period_end: 1798761600,
  });
  const pick = (...subs: ReturnType<typeof sub>[]) => currentEntitlement(subs, USER, new Date(0))?.stripe_subscription_id;

  it("prefers a live subscription, then a failing one, then the newest", () => {
    expect(pick(sub("a", "active", 1), sub("b", "past_due", 2), sub("c", "canceled", 3))).toBe("sub_a");
    expect(pick(sub("b", "past_due", 2), sub("c", "canceled", 3))).toBe("sub_b");
    expect(pick(sub("c", "canceled", 3), sub("d", "canceled", 4))).toBe("sub_d");
  });

  it("ignores another player's subscription", () => {
    expect(pick(sub("a", "active", 1, "00000000-0000-4000-8000-000000000000"))).toBeUndefined();
  });
});
