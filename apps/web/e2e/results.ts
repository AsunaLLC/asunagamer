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
 * player would. Retries until the sheet is collapsed, since the review can grow
 * again between finding the button and tapping it.
 */
export async function collapseResults(page: Page) {
  const sheet = results(page);
  const body = sheet.locator(".results-body");
  // The sheet may still be on its way in (a missing body would count as hidden).
  await expect(sheet.getByRole("button", { name: /results: / })).toBeVisible();
  await expect(async () => {
    if (await body.isHidden()) return;
    if ((await page.locator(".results-bar").getAttribute("data-stuck")) === "true") {
      await page.locator(".results-bar-slot").evaluate((slot) => slot.scrollIntoView({ block: "center" }));
    }
    // Mid-screen before the tap: Playwright's own scroll goes only as far as it must, which can leave the
    // button under the sticky top bar (taller on staging, with its strip) and every retry hitting the bar.
    const hide = sheet.getByRole("button", { name: /^Hide results/ });
    await hide.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await hide.click({ timeout: 1000 });
    await expect(body).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(sheet.getByRole("button", { name: /^Show results/ })).toHaveAttribute("aria-expanded", "false");
}

/** Expand the sheet again from its bar. */
export async function expandResults(page: Page) {
  await results(page).getByRole("button", { name: /^Show results/ }).click();
  await expect(results(page).getByRole("button", { name: /^Hide results/ })).toHaveAttribute("aria-expanded", "true");
}
