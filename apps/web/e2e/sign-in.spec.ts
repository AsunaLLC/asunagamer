import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// Run against an account-enabled export. Only the network is mocked.
test("email sign-in asks for the emailed code and signs in on this device", async ({ page, context }) => {
  const email = "river@example.com";
  let sent = 0;
  await context.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: {} } }));
  await context.route("**/auth/v1/otp*", (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ email });
    sent += 1;
    return route.fulfill({ json: {} });
  });
  await context.route("**/rest/v1/**", (route) => route.fulfill({ json: [] }));
  await context.route("**/auth/v1/verify*", (route) => {
    const body = route.request().postDataJSON() as { token?: string };
    if (body.token !== "123456") {
      return route.fulfill({ status: 403, json: { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" } });
    }
    expect(body).toMatchObject({ email, type: "email" });
    return route.fulfill({
      json: {
        access_token: "fixture", refresh_token: "fixture", expires_in: 3600,
        token_type: "bearer", user: { id: "fixture", email },
      },
    });
  });

  await page.clock.install();
  await page.goto("./");
  const profile = page.getByRole("button", { name: /Open Profile$/ });
  await profile.tap();
  const dialog = page.locator("dialog[open]");
  const account = dialog.getByTestId("account-link");
  test.skip(!(await account.isVisible()), "Guest-only export");
  await account.tap();
  await dialog.getByLabel("Email address").fill(email);
  await dialog.getByRole("button", { name: "Email me a code" }).tap();
  await expect(dialog).toHaveCount(1);
  await expect(dialog.getByRole("status")).toContainText(`We sent a 6-digit code to ${email}`);
  await expect(dialog).toContainText("spam");
  const resend = dialog.getByRole("button", { name: /^Send a new code/ });
  await expect(resend).toBeDisabled();
  await page.clock.fastForward(60_000);
  await resend.tap();
  await expect(resend).toBeDisabled();
  expect(sent).toBe(2);

  const code = dialog.getByLabel("Code from the email");
  await code.fill("000000");
  await dialog.getByRole("button", { name: "Sign in" }).tap();
  await expect(dialog.getByRole("alert")).toContainText("That code didn't work");
  await expect(dialog).not.toContainText("Token has expired");

  // A pasted code, spaces and all, is checked without pressing Sign in.
  await code.fill("");
  await code.fill("123 456");
  await expect(dialog).toHaveAccessibleName("Your account");
  await expect(dialog).toContainText(`Signed in as ${email}`);
});

test("switching addresses clears the previous email without opening another dialog", async ({ page }) => {
  await page.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: {} } }));
  await page.route("**/auth/v1/otp*", (route) => route.fulfill({ json: {} }));
  await page.goto("./");
  await page.getByRole("button", { name: /Open Profile$/ }).tap();
  const dialog = page.locator("dialog[open]");
  const account = dialog.getByTestId("account-link");
  test.skip(!(await account.isVisible()), "Guest-only export");
  await account.tap();
  const email = dialog.getByLabel("Email address");
  await email.fill("river@example.com");
  await dialog.getByRole("button", { name: "Email me a code" }).tap();
  await dialog.getByRole("button", { name: "Use a different email" }).tap();
  await expect(email).toHaveValue("");
  await expect(dialog).toHaveCount(1);
});

test("email callback explains missing browser state and expired links", async ({ page }) => {
  await page.goto("./auth/callback/?code=fixture");
  const failure = page.locator(".auth-callback");
  await expect(failure.getByRole("heading")).toBeVisible();
  test.skip((await failure.innerText()).includes("Accounts aren't available"), "Guest-only export");
  await expect(failure).toContainText("same browser");
  await expect(failure).toContainText("same device");
  await page.goto("./auth/callback/#error=access_denied&error_code=otp_expired");
  await expect(failure).toContainText("expired or was already used");
  await failure.getByRole("link", { name: "Back to today" }).tap();
  await expect(page.locator(".site-header")).toBeVisible();
});

/** Shifts the player didn't cause, summed (the CLS for that stretch), and since when to count them. */
async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __shifts: number[] };
    w.__shifts = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
        if (!e.hadRecentInput) w.__shifts.push(e.value);
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  return {
    reset: () => page.evaluate(() => ((window as unknown as { __shifts: number[] }).__shifts.length = 0)),
    total: () => page.evaluate(() => (window as unknown as { __shifts: number[] }).__shifts.reduce((a, b) => a + b, 0)),
  };
}

// The providers check answers late (or fails) after sign-in opens: the email form must not move either way.
for (const [name, answer] of [
  ["Google loads late", { status: 200, json: { external: { google: true } } }],
  ["the providers check fails", { status: 500, json: {} }],
] as const) {
  test(`opening sign-in moves nothing when ${name}`, async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/auth/v1/settings", async (route) => {
      await held;
      await route.fulfill(answer);
    });
    const shifts = await watchShifts(page);
    await page.goto("./");
    await page.getByRole("button", { name: /Open Profile$/ }).tap();
    const dialog = page.locator("dialog[open]");
    const account = dialog.getByTestId("account-link");
    test.skip(!(await account.isVisible()), "Guest-only export");
    await account.tap();
    const email = dialog.getByLabel("Email address");
    await expect(email).toBeVisible();
    const before = (await email.boundingBox())!;
    await page.waitForTimeout(600); // past the tap's input window, so any shift from here counts
    await shifts.reset();
    release();
    if (answer.status === 200) await expect(dialog.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    await page.waitForTimeout(500);
    expect(await email.boundingBox()).toEqual(before);
    expect(await shifts.total()).toBeLessThanOrEqual(0.01);
  });
}

test("a second sign-in draws its provider buttons from the first paint", async ({ page }) => {
  await page.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: { google: true } } }));
  await page.goto("./");
  await page.getByRole("button", { name: /Open Profile$/ }).tap();
  const dialog = page.locator("dialog[open]");
  const account = dialog.getByTestId("account-link");
  test.skip(!(await account.isVisible()), "Guest-only export");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:auth-providers"))).toBe("1");
  await account.tap();
  // The profile asked already, so Google is there the moment the sign-in step opens.
  expect(await dialog.getByRole("button", { name: "Continue with Google" }).count()).toBe(1);
  await expect(dialog.locator(".account-provider-slot")).toHaveCount(0);
});
