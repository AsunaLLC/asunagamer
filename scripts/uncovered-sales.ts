/**
 * Premium sold in a country where Stripe doesn't take on the sales tax or VAT.
 * The terms promise to cancel and refund those (docs/stripe-go-live.md).
 *
 *   pnpm uncovered-sales                       list them; exits 1 if any need a refund
 *   pnpm uncovered-sales refund <invoice id>   cancel and refund one, after you type "refund"
 *   pnpm uncovered-sales done <invoice id>     mark one as refunded by hand in the Dashboard
 *
 * Every refund needs a person's OK. `--yes` skips the typing, for an agent
 * that has been given that OK for that one sale. `--sandbox` uses the sandbox.
 *
 * Reads the Stripe key from the macOS Keychain (account purrhaps) and never
 * prints it. Prints no names, emails or customer ids.
 */
import { execFileSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

/** Longer than Stripe's 60 days for refunds, so nothing drops off the list unseen. */
const DAYS = 90;
const DONE = "refunded";

export class StripeError extends Error {
  constructor(
    message: string,
    readonly code: string | null,
  ) {
    super(message);
  }
}

export type Call = (method: "GET" | "POST" | "DELETE", path: string, params?: Record<string, string>) => Promise<unknown>;

export interface Invoice {
  id: string;
  created: number;
  total: number;
  currency: string;
  status: string;
  customer_address: { country: string | null } | null;
  automatic_tax: { liability: { type: string } | null };
  metadata: Record<string, string>;
  parent: { subscription_details: { subscription: string } | null } | null;
  payments?: { data: { status: string; payment: { payment_intent?: string } }[] } | null;
}

/** Paid, the tax isn't Stripe's, and nobody has refunded it yet. */
export function needsRefund(invoice: Invoice): boolean {
  return (
    invoice.status === "paid" &&
    invoice.total > 0 &&
    invoice.automatic_tax.liability?.type !== "stripe" &&
    invoice.metadata.uncovered_sale !== DONE
  );
}

export async function findSales(call: Call, since: number): Promise<Invoice[]> {
  const found: Invoice[] = [];
  let after = "";
  for (;;) {
    const page = (await call("GET", `invoices?status=paid&created[gte]=${since}&limit=100${after}`)) as {
      data: Invoice[];
      has_more: boolean;
    };
    found.push(...page.data.filter(needsRefund));
    const last = page.data.at(-1);
    if (!page.has_more || !last) return found;
    after = `&starting_after=${last.id}`;
  }
}

export async function markDone(call: Call, id: string): Promise<void> {
  await call("POST", `invoices/${id}`, { "metadata[uncovered_sale]": DONE });
}

/**
 * Cancel first, so a refund that fails can't leave the player being charged
 * again. "refund-by-hand" when the key may not refund: it's cancelled, but a
 * person has to refund it in the Dashboard. Safe to repeat.
 */
export async function cancelAndRefund(call: Call, id: string): Promise<"refunded" | "refund-by-hand"> {
  const invoice = (await call("GET", `invoices/${id}?expand[]=payments`)) as Invoice;
  if (!needsRefund(invoice)) throw new Error(`${id} isn't a paid sale from an uncovered country, or is already refunded.`);
  const subscription = invoice.parent?.subscription_details?.subscription;
  if (subscription) {
    const { status } = (await call("GET", `subscriptions/${subscription}`)) as { status: string };
    if (status !== "canceled") await call("DELETE", `subscriptions/${subscription}`);
  }
  const payment = invoice.payments?.data.find((p) => p.status === "paid")?.payment.payment_intent;
  if (!payment) return "refund-by-hand";
  try {
    await call("POST", "refunds", { payment_intent: payment });
  } catch (err) {
    if (!(err instanceof StripeError)) throw err;
    if (err.code === "more_permissions_required") return "refund-by-hand";
    if (err.code !== "charge_already_refunded") throw err;
  }
  await markDone(call, id);
  return "refunded";
}

function stripe(key: string): Call {
  return async (method, path, params) => {
    const res = await fetch(`https://api.stripe.com/v1/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        "Stripe-Version": "2026-11-18.endive",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params && new URLSearchParams(params).toString(),
      signal: AbortSignal.timeout(20_000),
    });
    const body = (await res.json()) as { error?: { message?: string; code?: string } };
    if (!res.ok) {
      const message = (body.error?.message ?? `HTTP ${res.status}`).replace(/[rs]k_(live|test)_\S+/g, "<key>");
      throw new StripeError(message, body.error?.code ?? null);
    }
    return body;
  };
}

function describe(invoice: Invoice): string {
  const country = invoice.customer_address?.country ?? "country unknown";
  const amount = `${(invoice.total / 100).toFixed(2)} ${invoice.currency.toUpperCase()}`;
  return `${invoice.id}  ${new Date(invoice.created * 1000).toISOString().slice(0, 10)}  ${country}  ${amount}`;
}

async function main(args: string[]): Promise<number> {
  const sandbox = args.includes("--sandbox");
  const [action = "list", id = ""] = args.filter((a) => !a.startsWith("--"));
  const item = sandbox ? "STRIPE_SANDBOX_SECRET_KEY" : "STRIPE_LIVE_SECRET_KEY";
  const key = execFileSync("security", ["find-generic-password", "-a", "purrhaps", "-s", item, "-w"], { encoding: "utf8" }).trim();
  if (key.includes("_live_") === sandbox) throw new Error(`${item} is for the wrong Stripe mode.`);
  const call = stripe(key);
  const dashboard = `https://dashboard.stripe.com/${sandbox ? "test/" : ""}invoices/${id}`;

  if (action === "list") {
    const sales = await findSales(call, Math.floor(Date.now() / 1000) - DAYS * 86_400);
    if (sales.length === 0) {
      console.log(`No sales from uncovered countries need a refund (last ${DAYS} days).`);
      return 0;
    }
    console.log(`${sales.length} from uncovered countries to cancel and refund:`);
    for (const sale of sales) console.log(`  ${describe(sale)}`);
    console.log("With the owner's OK, for each: pnpm uncovered-sales refund <invoice id>");
    return 1;
  }
  if (!/^in_[A-Za-z0-9]+$/.test(id) || !["refund", "done"].includes(action)) {
    console.error("Usage: pnpm uncovered-sales [refund|done <invoice id>] [--sandbox] [--yes]");
    return 2;
  }
  if (action === "done") {
    await markDone(call, id);
    console.log("Marked as refunded.");
    return 0;
  }
  console.log(describe((await call("GET", `invoices/${id}`)) as Invoice));
  if (!args.includes("--yes")) {
    if (!process.stdin.isTTY) {
      console.error("Nothing changed: a person has to type the confirmation.");
      return 2;
    }
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await prompt.question('Cancel this subscription now and refund it in full? Type "refund": ');
    prompt.close();
    if (answer.trim() !== "refund") {
      console.log("Nothing changed.");
      return 1;
    }
  }
  if ((await cancelAndRefund(call, id)) === "refunded") {
    console.log("Cancelled and refunded.");
    return 0;
  }
  console.log(`Cancelled, but this key can't refund. Refund it at ${dashboard}\nthen run: pnpm uncovered-sales done ${id}`);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (err: unknown) => {
      // 3, not 1: it couldn't find out, so it says nothing about sales.
      console.error(`Failed: ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 3;
    },
  );
}
