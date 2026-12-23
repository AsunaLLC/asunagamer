import type { Locator } from "@playwright/test";
import { expect, PREMIUM_BUILD, test } from "./fixtures";
import { FROZEN_NOW, TODAY } from "./queue";

// What a free player meets on a Premium build (production): today is free, the rest is locked.
// The other specs play as a subscriber (fixtures.ts), so the locks are covered here.
test.use({ premium: false, viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  test.skip(!PREMIUM_BUILD, "Premium locks are off in this build");
  await page.clock.setFixedTime(FROZEN_NOW);
});

async function expect44(control: Locator, what: string) {
  await expect(control, what).toBeVisible();
  const box = (await control.boundingBox())!;
  expect(box.height, `${what} height`).toBeGreaterThanOrEqual(44);
  expect(box.width, `${what} width`).toBeGreaterThanOrEqual(44);
}

test("a free player sees the random game, All days and past days locked, each a 44px tap to the Premium sheet", async ({ page }) => {
  await page.goto("/");
  const spin = page.getByTestId("random-game");
  await expect(spin).toHaveAttribute("data-locked", "true");
  await expect44(spin, "Random game");
  await spin.tap();
  await expect(page.locator("dialog[open] [data-premium-gate]")).toBeVisible();
  await page.keyboard.press("Escape");

  // Not by URL either: the spin page and an unplayed past day show the gate, never a game.
  await page.goto("/spin/?game=time-warp&level=l1");
  await expect(page.locator("[data-premium-gate]:visible")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.goto("/games/");
  await expect(page.locator("[data-premium-gate]:visible")).toBeVisible();

  // Today's puzzles stay free; its locked ways to All days are full-size taps.
  await page.route("**/cdn/games/**", (route) => route.abort());
  await page.goto("/play/?p=1");
  await expect44(page.getByRole("button", { name: "All days (Premium)" }), "top bar All days");
  await page.getByRole("button", { name: "Statistics" }).tap();
  const browse = page.locator("dialog[open]").getByRole("button", { name: "Browse all days (Premium)" });
  await expect44(browse, "Statistics' Browse all days");
  await browse.tap();
  await expect(page.locator("dialog[open] [data-premium-gate]")).toBeVisible();
});

test("a free player's unplayed past day shows the Premium sheet, not the game", async ({ page }) => {
  // A day later, so the e2e "today" is yesterday.
  await page.clock.setFixedTime(new Date(FROZEN_NOW.getTime() + 86_400_000));
  await page.goto(`/play/?n=${TODAY}`);
  await expect(page.locator("[data-premium-gate]:visible")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
});
