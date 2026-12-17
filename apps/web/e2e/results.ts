import { expect, type Page } from "@playwright/test";

/** A finished puzzle's results sheet: tier, score, Share, stats. Part of the page, under or beside the game, never over its review. */
export function results(page: Page) {
  return page.getByRole("region", { name: "Results", exact: true });
}

/**
 * Collapse the sheet to its bar so the game's own review is in full view.
 * While the bar's own spot is below the screen (a tall review still growing
 * after the finish, or the game scrolling to itself), it rides the bottom of
 * the screen and offers "Show results": scroll down to the sheet first, as a
 * player would.
 */
export async function collapseResults(page: Page) {
  const hide = results(page).getByRole("button", { name: /^Hide results/ });
  await expect(async () => {
    if ((await page.locator(".results-bar").getAttribute("data-stuck")) === "true") {
      await page.locator(".results-bar-slot").evaluate((slot) => slot.scrollIntoView({ block: "center" }));
    }
    await expect(hide).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await hide.click();
  await expect(results(page).getByRole("button", { name: /^Show results/ })).toHaveAttribute("aria-expanded", "false");
}

/** Expand the sheet again from its bar. */
export async function expandResults(page: Page) {
  await results(page).getByRole("button", { name: /^Show results/ }).click();
  await expect(results(page).getByRole("button", { name: /^Hide results/ })).toHaveAttribute("aria-expanded", "true");
}
