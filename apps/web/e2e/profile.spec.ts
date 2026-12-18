import { expect, test } from "./fixtures";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { results } from "./results";

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, timezoneId: "Asia/Tokyo" });

const score = {
  puzzleNumber: 1, gameId: "common-thread", outcome: "won", tries: 3, maxTries: 5,
  shareBody: "", completedAt: "2026-12-16T15:00:00.000Z",
};

test("profile, backup and account navigation never stack dialogs", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.goto("/");
  const profile = page.getByRole("button", { name: /Open Profile$/ });
  await expect(profile).toBeVisible();
  await expect(profile).not.toContainText("Profile");
  expect((await profile.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  // Model two open requests in the same turn, before the first close event can fire.
  await profile.evaluate((button) => {
    button.addEventListener("click", () => {
      document.body.appendChild(document.createElement("dialog")).showModal();
    }, { once: true });
  });
  await profile.focus();
  await page.keyboard.press("Enter");
  const open = page.locator("dialog[open]");
  await expect(open).toHaveCount(1);
  await expect(open).toHaveAccessibleName("Your profile");
  await page.getByLabel("Display name").fill("River");
  await open.getByRole("radio", { name: "Ginger tabby" }).check();
  // Backup and restore are always shown, no disclosure to open.
  await expect(page.getByRole("region", { name: "Save or restore progress" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download backup" })).toBeVisible();
  await expect(open).toHaveCount(1);

  // The normal CI export is guest-only. Exercise the account step on account-enabled builds.
  const account = open.getByTestId("account-link");
  if (await account.isVisible()) {
    await account.tap();
    await expect(open).toHaveCount(1);
    await expect(open).toHaveAccessibleName("Sign in");
    await expect(open.getByRole("button", { name: "Close" })).toHaveCount(1);
    await expect(page.getByLabel("Display name")).toBeHidden();
    await open.getByRole("button", { name: "Back" }).tap();
    await expect(account).toBeFocused();
    await expect(page.getByLabel("Display name")).toHaveValue("River");
    await expect(open.getByRole("radio", { name: "Ginger tabby" })).toBeChecked();
    await expect(page.getByRole("button", { name: "Download backup" })).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(open).toHaveCount(0);
  await expect(profile).toBeFocused();
});

test("a legacy guest keeps their identity and can change the cat without changing accounts", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 560 });
  const legacy = { id: "06250000-0000-4000-8000-000000000001", displayName: "River", color: "#ff8fa3" };
  await page.addInitScript((player) => {
    if (!localStorage.getItem("dg:v2:profile")) localStorage.setItem("dg:v2:profile", JSON.stringify(player));
  }, legacy);
  await page.goto("/");
  const profile = page.getByRole("button", { name: "River: Open Profile" });
  const portrait = profile.locator(".avatar");
  await expect(page.locator(".wordmark .brand-mark svg")).toBeVisible();
  await expect(portrait).toHaveAttribute("data-avatar", "black");
  await profile.tap();
  const cats = page.getByRole("group", { name: "Choose a cat" });
  await expect(cats).toBeInViewport({ ratio: 1 });
  await expect(cats.getByRole("radio", { name: "Black cat" })).toBeChecked();
  await cats.getByRole("radio", { name: "Tuxedo" }).check();
  await expect(page.locator(".name-row .avatar")).toHaveAttribute("data-avatar", "tuxedo");
  await page.keyboard.press("Escape");
  await expect(portrait).toHaveAttribute("data-avatar", "black");
  await profile.tap();
  await cats.getByRole("radio", { name: "Siamese" }).check();
  await page.getByRole("button", { name: "Save profile" }).tap();
  await page.reload();
  await expect(portrait).toHaveAttribute("data-avatar", "siamese");
  await expect(page.locator("#personal-title .avatar")).toHaveAttribute("data-avatar", "siamese");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("dg:v2:profile")!))).toEqual({
    ...legacy, avatar: "siamese",
  });
});

test("a new profile keeps existing results across edits and the Seattle rollover", async ({ page, request }) => {
  await serveAsToday(page, request, score.gameId);
  await page.clock.setFixedTime(new Date("2026-12-17T07:59:59Z"));
  await page.addInitScript((result) => localStorage.setItem("dg:v2:results", JSON.stringify({ 1: result })), score);
  await page.goto("/");
  const profile = page.getByRole("button", { name: /Profile$/ });
  await expect(profile).toContainText("Guest");
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("dg:v2:profile")!).id);
  await profile.click();
  const name = page.getByLabel("Display name");
  await name.fill("   ");
  await expect(page.getByRole("button", { name: "Save profile" })).toBeDisabled();
  await name.fill("River");
  await page.getByRole("radio", { name: "Purple" }).check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.reload();
  await expect(profile).toContainText("River");
  await expect(page.locator("section.today .day-list li").first()).toContainText("Good · Solved in 3/5");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("dg:v2:profile")!))).toMatchObject({
    id, displayName: "River", color: "#7b5cff",
  });
  await page.clock.setFixedTime(new Date("2026-12-17T08:00:00Z"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.locator("main")).toHaveAttribute("data-puzzle-number", "2");
  const yesterday = page.getByRole("region", { name: "Yesterday" });
  await expect(yesterday.locator(".tier-pill")).toHaveText("Good · Solved in 3/5");
  await expect(yesterday.getByRole("link")).toHaveCount(0);
  // One of the day's three puzzles doesn't make a streak day.
  await expect(page.locator("section.today")).not.toContainText("-day streak");
  // Each result shows once: yesterday's is under Yesterday, not again in the history.
  await expect(page.getByRole("heading", { name: "Stats & history" })).toBeVisible();
  await expect(page.locator(".history")).not.toContainText("Common Thread");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("a backup needs confirmation and cannot reopen a completed game", async ({ page, browser, request }) => {
  await serveAsToday(page, request, score.gameId);
  const dayOne = new Date("2026-12-16T20:00:00Z");
  await page.clock.setFixedTime(dayOne);
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Profile$/ })).toBeVisible();
  await page.evaluate((r) => {
    const profile = JSON.parse(localStorage.getItem("dg:v2:profile")!);
    localStorage.setItem("dg:v2:profile", JSON.stringify({ ...profile, displayName: "灯り7🇯🇵", avatar: "patches" }));
    localStorage.setItem("dg:v2:results", JSON.stringify({ 1: r }));
  }, score);
  await page.reload();
  await page.getByRole("button", { name: /Profile$/ }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download backup" }).click();
  const file = await (await download).path();

  const other = await browser.newPage({ viewport: { width: 320, height: 640 }, isMobile: true });
  await serveAsToday(other, request, score.gameId);
  await other.clock.setFixedTime(dayOne);
  await other.goto("/");
  await other.getByRole("button", { name: /Profile$/ }).click();
  const input = other.getByLabel("Restore from a file");
  const original = await other.evaluate(() => localStorage.getItem("dg:v2:profile"));
  const invalid = {
    format: "daily-guesser-v2", profile: JSON.parse(original!), results: [{ ...score, tries: 99 }],
  };
  await input.setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(invalid)) });
  await expect(other.getByText(/Choose a valid Purrhaps backup/)).toBeVisible();
  await input.setInputFiles(file);
  await expect(other.getByRole("dialog")).toContainText("Found 1 results for 灯り7.");
  const confirm = other.getByRole("button", { name: "Restore progress", exact: true });
  await expect(confirm).toBeVisible();
  expect(await other.evaluate(() => localStorage.getItem("dg:v2:results"))).toBeNull();
  expect(await other.evaluate(() => localStorage.getItem("dg:v3:results"))).toBeNull();
  await confirm.click();
  await expect(other.getByText("Added 1 of 1 results.")).toBeVisible();
  expect(await other.evaluate(() => localStorage.getItem("dg:v2:profile"))).toBe(original);
  await input.setInputFiles(file);
  await other.getByRole("checkbox", { name: /Replace my current profile/ }).check();
  await confirm.click();
  await expect(other.getByRole("radio", { name: "Spotted cat" })).toBeChecked();
  await other.getByRole("button", { name: "Close", exact: true }).click();
  // Today's card reads results when the page loads.
  await other.reload();
  await other.locator("section.today").getByRole("link", { name: /^Puzzle 1: Common Thread/ }).click();
  await expect(results(other).getByRole("button", { name: /results: \w+ Solved in 3\/5$/ })).toBeVisible();
  await expect(other.getByText(/restored without a board/)).toBeVisible();
  await expect(other.locator("iframe")).toHaveCount(0);
  await other.close();
});

test("legacy games keep their own result and board after the queue shifts", async ({ page, request }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T18:00:00Z"));
  await serveAsToday(page, request, "common-thread");
  await page.goto("/");
  await page.evaluate((result) => {
    localStorage.setItem("dg:v2:results", JSON.stringify({ 1: { ...result, gameId: "price-check", score: 83 } }));
    localStorage.setItem("dg:v2:game:42", "common-thread");
    localStorage.setItem("dg:v2:state:42", JSON.stringify({ guesses: ["whiskers"] }));
  }, score);
  await page.reload();
  await page.getByRole("link", { name: "Continue" }).click();
  await expect(page.frameLocator("iframe").getByRole("list", { name: "Wrong guesses" })).toContainText("WHISKERS");
  // Day 1 now opens with Common Thread (its board is still there) and has Price Check's old result.
  await page.goto("/games/");
  const day = page.locator('.game-row[data-puzzle-number="1"]');
  await expect(day).toHaveAttribute("data-status", "in-progress");
  await expect(day).toContainText("1/3 done");
  await page.goto("/");
  // Price Check's old result is on today's card, so the history doesn't repeat it.
  await expect(page.locator("section.today .day-list")).toContainText("Price Check");
  await expect(page.getByTestId("tier-great")).toHaveText("1");
  await expect(page.locator("section.today")).not.toContainText("-day streak");
});
