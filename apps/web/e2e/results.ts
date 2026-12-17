import { expect, type Page } from "@playwright/test";

/** A finished puzzle's results sheet: tier, score, Share, stats. Part of the page, under or beside the game, never over its review. */
export function results(page: Page) {
  return page.getByRole("region", { name: "Results", exact: true });
}

/** Collapse the sheet to its bar so the game's own review is in full view. */
export async function collapseResults(page: Page) {
  await results(page).getByRole("button", { name: /^Hide results/ }).click();
  await expect(results(page).getByRole("button", { name: /^Show results/ })).toHaveAttribute("aria-expanded", "false");
}

/** Expand the sheet again from its bar. */
export async function expandResults(page: Page) {
  await results(page).getByRole("button", { name: /^Show results/ }).click();
  await expect(results(page).getByRole("button", { name: /^Hide results/ })).toHaveAttribute("aria-expanded", "true");
}
