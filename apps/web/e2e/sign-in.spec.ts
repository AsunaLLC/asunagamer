import type { BrowserContext, Page } from "@playwright/test";
import { ACCOUNTS_BUILD, BOT_CHECK_BUILD, expect, test } from "./fixtures";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, player: "guest" });

/** A guest's only way in from the home page: the header's Sign in button. */
function headerSignIn(page: Page) {
  return page.locator(".site-header").getByRole("button", { name: "Sign in" });
}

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
    if (body.token !== "12345678") {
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
  test.skip(!ACCOUNTS_BUILD, "Guest-only export");
  // A guest has no name, cat or profile: only Sign in.
  await expect(page.getByRole("button", { name: /Open Profile$/ })).toHaveCount(0);
  await headerSignIn(page).tap();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Email address").fill(email);
  await dialog.getByRole("button", { name: "Email me a code" }).tap();
  await expect(dialog).toHaveCount(1);
  await expect(dialog.getByRole("status")).toContainText(`We sent an 8-digit code to ${email}`);
  await expect(dialog).toContainText("spam");
  const resend = dialog.getByRole("button", { name: /^Send a new code/ });
  await expect(resend).toBeDisabled();
  await page.clock.fastForward(60_000);
  await resend.tap();
  await expect(resend).toBeDisabled();
  await expect.poll(() => sent).toBe(2);

  const code = dialog.getByLabel("Code from the email");
  await code.fill("00000000");
  await dialog.getByRole("button", { name: "Sign in" }).tap();
  await expect(dialog.getByRole("alert")).toContainText("That code didn't work");
  await expect(dialog).not.toContainText("Token has expired");

  // A pasted code, spaces and all, is checked without pressing Sign in.
  await code.fill("");
  await code.fill("1234 5678");
  await expect(dialog).toHaveAccessibleName("Your account");
  await expect(dialog).toContainText(`Signed in as ${email}`);
  await dialog.getByRole("button", { name: "Close" }).tap();
  // Signed in, the header swaps Sign in for the player's marked profile.
  await expect(headerSignIn(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: / Signed in: Open Profile$/ })).toBeVisible();
});

test("switching addresses clears the previous email without opening another dialog", async ({ page }) => {
  await page.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: {} } }));
  await page.route("**/auth/v1/otp*", (route) => route.fulfill({ json: {} }));
  await page.goto("./");
  test.skip(!ACCOUNTS_BUILD, "Guest-only export");
  const dialog = page.locator("dialog[open]");
  const account = headerSignIn(page);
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
    test.skip(!ACCOUNTS_BUILD, "Guest-only export");
    const dialog = page.locator("dialog[open]");
    const account = headerSignIn(page);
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
  test.skip(!ACCOUNTS_BUILD, "Guest-only export");
  const dialog = page.locator("dialog[open]");
  const account = headerSignIn(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:auth-providers"))).toBe("1");
  await account.tap();
  // The header asked already, so Google is there the moment sign-in opens.
  await expect(dialog).toBeVisible();
  expect(await dialog.getByRole("button", { name: "Continue with Google" }).count()).toBe(1);
  await expect(dialog.locator(".account-provider-slot")).toHaveCount(0);
});

/** Stands in for Cloudflare's script: hands out token-1, token-2..., after a tick when `interactive`. */
async function stubBotCheck(context: BrowserContext, interactive = false) {
  const loads: string[] = [];
  await context.route("https://challenges.cloudflare.com/**", (route) => {
    loads.push(route.request().url());
    return route.fulfill({
      contentType: "text/javascript",
      body: `(() => {
        let n = 0, host, options;
        const run = () => {
          const done = () => options.callback("token-" + ++n);
          if (!${interactive}) return void setTimeout(done, 50);
          options["before-interactive-callback"]();
          const box = document.createElement("button");
          box.type = "button";
          box.textContent = "Verify you are human";
          box.style.cssText = options.size === "compact" ? "width:150px;height:140px" : "width:100%;min-width:300px;height:65px";
          box.onclick = () => { box.remove(); options["after-interactive-callback"](); done(); };
          host.append(box);
        };
        window.turnstile = {
          render: (h, o) => { host = h; options = o; run(); return "w"; },
          reset: run,
          remove: () => {},
        };
      })()`,
    });
  });
  return loads;
}

const captchaToken = (body: unknown) =>
  (body as { gotrue_meta_security?: { captcha_token?: string } }).gotrue_meta_security?.captcha_token;

test("the bot check loads only once sign-in opens, and every code request carries a new token", async ({ page, context }) => {
  test.skip(!BOT_CHECK_BUILD, "No bot check in this export");
  const loads = await stubBotCheck(context);
  const tokens: unknown[] = [];
  await context.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: { google: true } } }));
  await context.route("**/auth/v1/otp*", (route) => {
    tokens.push(captchaToken(route.request().postDataJSON()));
    return route.fulfill({ json: {} });
  });
  await page.clock.install();
  await page.goto("./");
  await expect(headerSignIn(page)).toBeVisible();
  expect(loads).toHaveLength(0);
  await headerSignIn(page).tap();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Email address").fill("river@example.com");
  await dialog.getByRole("button", { name: "Email me a code" }).tap();
  await page.clock.runFor(100);
  await expect(dialog.getByRole("status").first()).toContainText("We sent an 8-digit code");
  await page.clock.fastForward(60_000);
  await dialog.getByRole("button", { name: "Send a new code" }).tap();
  await page.clock.runFor(100);
  await expect.poll(() => tokens).toEqual(["token-1", "token-2"]);
  expect(loads).toHaveLength(1);
});

for (const width of [390, 320]) {
  test(`a box to tick fits the sign-in dialog at ${width}px and sends the code once ticked`, async ({ page, context }) => {
    test.skip(!BOT_CHECK_BUILD, "No bot check in this export");
    // The room left above a phone keyboard.
    await page.setViewportSize({ width, height: 420 });
    await stubBotCheck(context, true);
    let sent = 0;
    await context.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: {} } }));
    await context.route("**/auth/v1/otp*", (route) => {
      sent += 1;
      return route.fulfill({ json: {} });
    });
    await page.goto("./");
    await headerSignIn(page).tap();
    const dialog = page.locator("dialog[open]");
    await dialog.getByLabel("Email address").fill("river@example.com");
    const box = dialog.getByRole("button", { name: "Verify you are human" });
    await expect(box).toBeInViewport({ ratio: 0.99 });
    await expect(dialog).toContainText("Tick the box to get your code.");
    const inner = (await dialog.locator(".account").boundingBox())!;
    const bounds = (await box.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(inner.x);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(inner.x + inner.width);
    await dialog.getByRole("button", { name: "Email me a code" }).tap();
    expect(sent).toBe(0);
    await box.tap();
    await expect(dialog).toContainText("We sent an 8-digit code");
    expect(sent).toBe(1);
    await expect(page.locator("dialog[open]")).toHaveCount(1);
  });
}

test("when no more email can go out, the player is told when to retry and can use a code they have", async ({ page, context }) => {
  const email = "river@example.com";
  await context.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: {} } }));
  await context.route("**/auth/v1/otp*", (route) =>
    route.fulfill({ status: 429, json: { code: 429, error_code: "over_email_send_rate_limit", msg: "email rate limit exceeded" } }),
  );
  await context.route("**/rest/v1/**", (route) => route.fulfill({ json: [] }));
  await context.route("**/auth/v1/verify*", (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ email, token: "12345678" });
    return route.fulfill({
      json: { access_token: "fixture", refresh_token: "fixture", expires_in: 3600, token_type: "bearer", user: { id: "fixture", email } },
    });
  });
  await page.goto("./");
  test.skip(!ACCOUNTS_BUILD, "Guest-only export");
  await headerSignIn(page).tap();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Email address").fill(email);
  await dialog.getByRole("button", { name: "Email me a code" }).tap();
  await expect(dialog.getByRole("alert")).toContainText("Try again in an hour");
  await dialog.getByRole("button", { name: "Enter a code I already have" }).tap();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await dialog.getByLabel("Code from the email").fill("12345678");
  await expect(dialog).toContainText(`Signed in as ${email}`);
});

test("asking again too soon goes to the code already sent, with the real wait", async ({ page, context }) => {
  await context.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: {} } }));
  await context.route("**/auth/v1/otp*", (route) =>
    route.fulfill({
      status: 429,
      json: { code: 429, error_code: "over_email_send_rate_limit", msg: "For security purposes, you can only request this after 42 seconds." },
    }),
  );
  await page.clock.install();
  await page.goto("./");
  test.skip(!ACCOUNTS_BUILD, "Guest-only export");
  await headerSignIn(page).tap();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Email address").fill("river@example.com");
  await dialog.getByRole("button", { name: "Email me a code" }).tap();
  await expect(dialog.getByLabel("Code from the email")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Send a new code in 4\ds$/ })).toBeDisabled();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
});
