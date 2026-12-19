import { expect, test } from "./fixtures";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// Run against an account-enabled export. Only the network is mocked: the
// browser client still generates a verifier and handles the callback itself.
test("email sign-in uses the newest link, not a passcode, and updates the original tab", async ({ page, context }) => {
  const email = "river@example.com";
  const requests: string[] = [];
  await context.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: {} } }));
  await context.route("**/auth/v1/otp*", (route) => {
    const request = route.request();
    expect(request.postDataJSON()).toMatchObject({ email, code_challenge: expect.any(String) });
    requests.push(new URL(request.url()).searchParams.get("redirect_to") ?? "");
    return route.fulfill({ json: {} });
  });
  await context.route("**/rest/v1/**", (route) => route.fulfill({ json: [] }));
  await context.route("**/auth/v1/token?grant_type=pkce", (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ auth_code: "fixture", code_verifier: expect.any(String) });
    return route.fulfill({
      json: {
        access_token: "fixture", refresh_token: "fixture", expires_in: 3600,
        token_type: "bearer", user: { id: "fixture", email },
      },
    });
  });

  await page.clock.install();
  await page.goto("./");
  const home = page.url();
  const profile = page.getByRole("button", { name: /Open Profile$/ });
  await profile.tap();
  const dialog = page.locator("dialog[open]");
  const account = dialog.getByTestId("account-link");
  test.skip(!(await account.isVisible()), "Guest-only export");
  await account.tap();
  await dialog.getByLabel("Email address").fill(email);
  await dialog.getByRole("button", { name: "Email me a sign-in link" }).tap();
  await expect(dialog).toHaveCount(1);
  await expect(dialog.getByRole("status")).toContainText(`We sent a sign-in link to ${email}`);
  await expect(dialog).toContainText("this browser on this device");
  await expect(dialog).toContainText("spam");
  await expect(dialog.locator("input:visible")).toHaveCount(0);
  const resend = dialog.getByRole("button", { name: /^Resend link/ });
  await expect(resend).toBeDisabled();
  await page.clock.fastForward(50_000);
  await expect(resend).toBeDisabled();
  await page.clock.fastForward(10_000);
  await resend.tap();
  await expect(resend).toBeDisabled();
  const callback = `${home}auth/callback/`;
  expect(requests).toEqual([callback, callback]);
  const before = await profile.boundingBox();
  const link = await context.newPage();
  await link.goto(`${callback}?code=fixture`);
  await expect(link).toHaveURL(home);
  await expect(dialog).toHaveAccessibleName("Your account");
  await expect(dialog).toContainText(`Signed in as ${email}`);
  await dialog.getByRole("button", { name: "Close" }).tap();
  await expect(page.locator(".site-header")).not.toContainText(/Synced|Sign in|Profile/);
  expect(await profile.boundingBox()).toEqual(before);
  await profile.tap();
  await expect(account).toHaveText("Account");
  await expect(dialog).not.toContainText("Your name and avatar stay in this browser.");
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
  await dialog.getByRole("button", { name: "Email me a sign-in link" }).tap();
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
