import { expect, test } from "./fixtures";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { results } from "./results";

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, timezoneId: "Asia/Tokyo" });

const score = {
  puzzleNumber: 1, gameId: "common-thread", outcome: "won", tries: 3, maxTries: 5,
  shareBody: "", completedAt: "2026-12-16T15:00:00.000Z",
};

test("profile and account navigation never stack dialogs", async ({ page }) => {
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

  // The normal CI export is guest-only. Exercise the account step on account-enabled builds.
  const account = open.getByTestId("account-link");
  if (await account.isVisible()) {
    // With accounts on, only a signed-in player has a profile, and it leads with the account.
    await expect(open.getByRole("region", { name: "Your account" })).toContainText("Signed in as");
    await account.tap();
    await expect(open).toHaveCount(1);
    await expect(open).toHaveAccessibleName("Your account");
    await expect(open.getByRole("button", { name: "Close" })).toHaveCount(1);
    await expect(page.getByLabel("Display name")).toBeHidden();
    await open.getByRole("button", { name: "Back" }).tap();
    await expect(account).toBeFocused();
    await expect(page.getByLabel("Display name")).toHaveValue("River");
    await expect(open.getByRole("radio", { name: "Ginger tabby" })).toBeChecked();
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
  const profile = page.getByRole("button", { name: /^River(, signed in)?: Open Profile$/ });
  const portrait = profile.locator(".avatar");
  await expect(page.locator(".wordmark .brand-mark svg")).toBeVisible();
  await expect(portrait).toHaveAttribute("data-avatar", "black");
  await expect(portrait).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(portrait).toHaveCSS("border-width", "0px");
  await profile.tap();
  const cats = page.getByRole("group", { name: "Choose a cat" });
  await expect(cats).toBeInViewport({ ratio: 1 });
  await expect(cats.getByRole("radio", { name: "Black cat" })).toBeChecked();
  await cats.getByRole("radio", { name: "Tuxedo" }).check();
  await expect(cats.locator("input:checked + .avatar")).not.toHaveCSS("box-shadow", "none");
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
    id: legacy.id, displayName: legacy.displayName, avatar: "siamese",
  });
});

test("only the exact old guest default changes, and the new name fits a narrow header", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 560 });
  await page.addInitScript(() => {
    if (!localStorage.getItem("dg:v2:profile")) {
      localStorage.setItem("dg:v2:profile", JSON.stringify({
        id: "68ca1220-0000-4000-8000-000000000001", displayName: "Guest 68CA", color: "#ff8fa3",
      }));
    }
  });
  await page.goto("/");
  const profile = page.getByRole("button", { name: /Open Profile$/ });
  await expect(profile.locator("bdi")).toHaveText("Velvet Beans");
  await page.evaluate(() => document.fonts.ready);
  expect(await profile.locator("bdi").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await profile.tap();
  await expect(page.getByLabel("Display name")).toHaveValue("Velvet Beans");
  await page.getByLabel("Display name").fill("Guest 68CA");
  await page.getByRole("button", { name: "Save profile" }).tap();
  await page.reload();
  await expect(profile.locator("bdi")).toHaveText("Guest 68CA");
});

test("a new profile keeps existing results across edits and the Seattle rollover", async ({ page, request }) => {
  await serveAsToday(page, request, score.gameId);
  await page.clock.setFixedTime(new Date("2026-12-17T07:59:59Z"));
  await page.addInitScript((result) => localStorage.setItem("dg:v2:results", JSON.stringify({ 1: result })), score);
  await page.goto("/");
  const profile = page.getByRole("button", { name: /Profile$/ });
  await expect(profile.locator("bdi")).toHaveText(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("dg:v2:profile")!).id);
  await profile.click();
  const name = page.getByLabel("Display name");
  await name.fill("   ");
  await expect(page.getByRole("button", { name: "Save profile" })).toBeDisabled();
  await name.fill("River");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.reload();
  await expect(profile).toContainText("River");
  await expect(page.locator("section.today .day-list li").first()).toContainText("Good · Solved in 3/5");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("dg:v2:profile")!))).toMatchObject({
    id, displayName: "River",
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
  await expect(page.locator(".history", { hasText: "Common Thread" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("a finished result without a local board cannot reopen the game", async ({ page, request }) => {
  await serveAsToday(page, request, score.gameId);
  const dayOne = new Date("2026-12-16T20:00:00Z");
  await page.clock.setFixedTime(dayOne);
  await page.addInitScript((r) => {
    localStorage.setItem("dg:v2:results", JSON.stringify({ 1: r }));
  }, score);
  await page.goto("/");
  await page.locator("section.today").getByRole("link", { name: /^Puzzle 1: Common Thread/ }).click();
  await expect(results(page).getByRole("button", { name: /results: \w+ Solved in 3\/5$/ })).toBeVisible();
  await expect(page.getByText(/restored without a board/)).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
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
  const stats = page.getByRole("region", { name: "Statistics" });
  await stats.scrollIntoViewIfNeeded();
  await expect(stats.getByTestId("stat-played")).toHaveText("1");
  await expect(stats.getByTestId("stat-winrate")).toHaveText("100");
  await expect(page.locator("section.today")).not.toContainText("-day streak");
});
