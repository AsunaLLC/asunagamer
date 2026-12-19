import { expect, test } from "@playwright/test";
import { FROZEN_NOW, serveAsToday } from "./queue";

// Reduced motion keeps the demo paused on step 1, so only the keys move it.
test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

test("the how-to-play demo's step slider works from the keyboard", async ({ page, request }) => {
  await serveAsToday(page, request, "time-warp");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  const intro = game.getByRole("dialog", { name: "How to play Time Warp" });
  const steps = intro.getByRole("slider", { name: "Demo step" });
  await expect(steps).toHaveAttribute("aria-valuenow", "1");
  const last = (await steps.getAttribute("aria-valuemax"))!;

  // Keys aimed at the intro's own controls reach them; the intro only holds back keys meant for the game.
  await steps.focus();
  await page.keyboard.press("ArrowRight");
  await expect(steps).toHaveAttribute("aria-valuenow", "2");
  await page.keyboard.press("ArrowLeft");
  await expect(steps).toHaveAttribute("aria-valuenow", "1");
  await page.keyboard.press("End");
  await expect(steps).toHaveAttribute("aria-valuenow", last);
  await page.keyboard.press("Home");
  await expect(steps).toHaveAttribute("aria-valuenow", "1");
  await expect(steps).toHaveAttribute("aria-valuetext", new RegExp(`^Step 1 of ${last}: `));

  // Start still works by keyboard, and the game appears.
  await intro.getByRole("button", { name: "Start" }).focus();
  await page.keyboard.press("Enter");
  await expect(intro).toHaveCount(0);
  await expect(game.locator(".order-card").first()).toBeVisible();
});
