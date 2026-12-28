import type { Locator, Page } from "@playwright/test";
import { expect, PREMIUM_BUILD, test } from "./fixtures";
import { FROZEN_NOW } from "./queue";
import { playedFreeGame } from "./spin";

// A player whose Premium payment failed can fix or cancel it, and is never sold a second subscription.
test.use({ premium: false, viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

type Status = { premium: boolean; paymentFailed?: boolean };

/** Stub the player's status and the billing function; returns what the page asked billing to do. */
async function stubBilling(page: Page, status: Status, reply: (action: string) => { status?: number; json: unknown }) {
  const actions: string[] = [];
  await page.route("**/rest/v1/rpc/premium_status*", (route) => route.fulfill({ json: status }));
  await page.route("**/functions/v1/billing", (route) => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    const { action } = route.request().postDataJSON() as { action: string };
    actions.push(action);
    return route.fulfill(reply(action));
  });
  await page.route("https://billing.stripe.com/**", (route) => route.fulfill({ contentType: "text/html", body: "portal" }));
  return actions;
}

async function openAccount(page: Page): Promise<Locator> {
  await page.goto("/");
  await page.getByRole("button", { name: /Open Profile$/ }).tap();
  await page.locator("dialog[open]").getByTestId("account-link").tap();
  return page.locator("dialog[open]");
}

async function expect44(control: Locator) {
  await expect(control).toBeVisible();
  expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
}

test.beforeEach(async ({ page }) => {
  test.skip(!PREMIUM_BUILD, "Premium is off in this build");
  await page.clock.setFixedTime(FROZEN_NOW);
});

test("the account screen says the payment failed and opens Stripe to fix it", async ({ page }) => {
  const actions = await stubBilling(page, { premium: false, paymentFailed: true }, () => ({
    json: { url: "https://billing.stripe.com/p/session/test" },
  }));
  const dialog = await openAccount(page);
  await expect(dialog).toContainText("Your payment didn't go through");
  await expect(dialog.getByRole("button", { name: /^Get Premium/ })).toHaveCount(0);
  const fix = dialog.getByRole("button", { name: "Update card or pay" });
  await expect44(fix);
  await expect44(dialog.getByRole("button", { name: "Cancel subscription" }));
  await fix.tap();
  await page.waitForURL("https://billing.stripe.com/**");
  expect(actions).toEqual(["portal"]);
});

test("cancelling confirms in the same dialog, then Premium can be bought again", async ({ page }) => {
  const status: Status = { premium: false, paymentFailed: true };
  const actions = await stubBilling(page, status, () => {
    delete status.paymentFailed;
    return { json: { cancelled: 1 } };
  });
  const dialog = await openAccount(page);
  await dialog.getByRole("button", { name: "Cancel subscription" }).tap();
  await expect(dialog).toHaveCount(1);
  await dialog.getByRole("button", { name: "Keep it" }).tap();
  expect(actions).toEqual([]);
  await dialog.getByRole("button", { name: "Cancel subscription" }).tap();
  await expect(dialog).toContainText("Cancel your subscription?");
  await dialog.getByRole("button", { name: "Cancel subscription" }).tap();
  await expect(dialog.getByRole("status")).toHaveText("Subscription cancelled. You won't be charged.");
  await expect(dialog.getByRole("button", { name: /^Get Premium/ })).toBeVisible();
  expect(actions).toEqual(["cancel-failed"]);
});

test("the Premium sheet offers the fix instead of a second subscription", async ({ page, request }) => {
  // The page still thinks there is nothing to fix until checkout is refused.
  const status: Status = { premium: false };
  const actions = await stubBilling(page, status, () => {
    status.paymentFailed = true;
    return { status: 409, json: { error: "refused", paymentFailed: true } };
  });
  await page.goto("/");
  await playedFreeGame(page, request);
  await page.reload();
  await page.getByTestId("random-game").tap();
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: /^Get Premium/ }).tap();
  await expect(dialog.locator("[data-payment-failed]")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Get Premium/ })).toHaveCount(0);
  await expect(dialog).toHaveCount(1);
  expect(actions).toEqual(["checkout"]);
});
