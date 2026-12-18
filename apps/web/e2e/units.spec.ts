import { expect, type Page, test } from "@playwright/test";
import { FROZEN_NOW, serveAsToday } from "./queue";

// No saved choice: the region default (en-US: imperial) applies until the player picks.
test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true, locale: "en-US", storageState: { cookies: [], origins: [] } });

async function pickUnits(page: Page, system: "Metric" | "Imperial") {
  await page.getByRole("button", { name: /Profile$/ }).click();
  const units = page.getByRole("group", { name: "Units" });
  await units.getByRole("button", { name: system }).click();
  await expect(units.getByRole("button", { name: system })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
}

test("units default to the region, switch in the profile and redraw an open game", async ({ page, context, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  await serveAsToday(page, request, "ranked");
  await page.goto("/");

  // en-US matches imperial until the player chooses.
  await page.getByRole("button", { name: /Profile$/ }).click();
  const units = page.getByRole("group", { name: "Units" });
  await expect(units.getByRole("button", { name: "Imperial" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Matching your region: imperial.")).toBeVisible();
  await page.keyboard.press("Escape");
  await pickUnits(page, "Metric");
  expect(await page.evaluate(() => localStorage.getItem("dg:v2:units"))).toBe("metric");

  await page.locator("section.today").getByRole("link", { name: "Play", exact: true }).tap();
  const game = page.frameLocator("iframe");
  await game.getByRole("button", { name: "Start" }).click();
  await game.getByText("Lock in order").tap();
  const truth = game.getByRole("table", { name: "Your order beside the real order" }).locator(".review-truth");
  await expect(truth.first()).toContainText("142,984 km");

  // Switching in another tab redraws the open game in miles; the order and score don't move.
  const other = await context.newPage();
  await other.goto("/");
  await pickUnits(other, "Imperial");
  await expect(truth.first()).toContainText("88,800 mi");
  await expect(game.locator(".play-review")).not.toContainText(" km");
  await other.close();

  // The choice is saved: the game opens in miles again.
  await page.reload();
  await expect(truth.first()).toContainText("88,800 mi");
});
