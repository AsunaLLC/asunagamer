import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T18:00:00Z"));
});

test("landing → game browser lists all 14 games, plays one, and tracks local status", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("pageerror", (err) => consoleErrors.push(err.message));

  await page.goto("/");
  const browseLink = page.getByRole("link", { name: /Browse all games/ });
  await expect(browseLink).toBeVisible();
  await expect(browseLink).toContainText("14 games · Play any day");
  await browseLink.click();

  await expect(page).toHaveURL(/\/games\/$/);
  await expect(page.getByRole("heading", { name: "All games" })).toBeVisible();
  await expect(page.getByText("0/14 solved")).toBeVisible();

  const rows = page.locator(".game-list .game-row");
  await expect(rows).toHaveCount(14);

  // Verify no horizontal overflow on mobile.
  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(hasOverflow).toBe(false);

  // Check first and last games plus Today badge and unplayed status.
  const firstRow = page.locator('.game-row[data-puzzle-number="1"]');
  await expect(firstRow).toContainText("#1");
  await expect(firstRow).toContainText("Pounce");
  await expect(firstRow).toContainText("Today");
  await expect(firstRow).toContainText("Not played");

  const eighthRow = page.locator('.game-row[data-puzzle-number="8"]');
  await expect(eighthRow).toContainText("#8");
  await expect(eighthRow).toContainText("Six Degrees");
  await expect(eighthRow).toContainText("Toy Story");
  await expect(eighthRow).toContainText("Not played");

  const ninthRow = page.locator('.game-row[data-puzzle-number="9"]');
  await expect(ninthRow).toContainText("#9");
  await expect(ninthRow).toContainText("Ranked");
  await expect(ninthRow).toContainText("Not played");

  // Launch puzzle #8 (Six Degrees) directly from the browser.
  await eighthRow.click();
  await expect(page).toHaveURL(/\/play\/\?n=8$/);
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", "8");
  await expect(page.locator(".puzzle-meta")).toContainText("#8 · Six Degrees");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");

  // Make one move so state saves as in-progress, then return via topbar All games link.
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByText("Catch Me If You Can").tap();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v2:state:8"))).not.toBeNull();

  await page.getByRole("link", { name: "All games" }).click();
  await expect(page).toHaveURL(/\/games\/$/);
  await expect(page.locator('.game-row[data-puzzle-number="8"]')).toContainText("In progress");

  // Reopen #8 and complete it.
  await page.locator('.game-row[data-puzzle-number="8"]').click();
  await expect(page).toHaveURL(/\/play\/\?n=8$/);
  const resumed = page.frameLocator('iframe[title="Daily puzzle"]');
  await resumed.getByText("The Wolf of Wall Street").tap();
  await resumed.getByRole("button", { name: /Barbie/ }).tap();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("#8 · 3/6");
  await dialog.getByRole("link", { name: /Browse all games/ }).click();

  // Browser now shows Won status, updated tally, and working filters.
  await expect(page).toHaveURL(/\/games\/$/);
  await expect(page.getByText("1/14 solved")).toBeVisible();
  await expect(page.locator('.game-row[data-puzzle-number="8"]')).toContainText("Won · 3/6");

  await page.getByRole("button", { name: "Finished (1)" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Six Degrees");

  await page.getByRole("button", { name: "To play (13)" }).click();
  await expect(rows).toHaveCount(13);

  await page.getByRole("button", { name: "All (14)" }).click();
  await expect(rows).toHaveCount(14);

  expect(consoleErrors).toEqual([]);
});
