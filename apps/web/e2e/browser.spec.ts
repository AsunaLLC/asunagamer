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

  const sixRow = page.locator(".game-row", { hasText: "Six Degrees" });
  const six = (await sixRow.getAttribute("data-puzzle-number"))!;
  await expect(sixRow).toContainText(`#${six}`);
  await expect(sixRow).toContainText("Toy Story");
  await expect(sixRow).toContainText("Not played");

  const ninthRow = page.locator('.game-row[data-puzzle-number="9"]');
  await expect(ninthRow).toContainText("#9");
  await expect(ninthRow).toContainText("Ranked");
  await expect(ninthRow).toContainText("Not played");

  // Launch Six Degrees directly from the browser.
  await sixRow.click();
  await expect(page).toHaveURL(new RegExp(`/play/\\?n=${six}$`));
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", six);
  await expect(page.locator(".puzzle-meta")).toContainText(`#${six} · Six Degrees`);
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");

  // Make one move so state saves as in-progress, then return via topbar All games link.
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: "Start" }).tap();
  await game.getByText("Catch Me If You Can").tap();
  await expect.poll(() => page.evaluate((n) => localStorage.getItem(`dg:v2:state:${n}`), six)).not.toBeNull();

  await page.getByRole("link", { name: "All games" }).click();
  await expect(page).toHaveURL(/\/games\/$/);
  await expect(sixRow).toContainText("In progress");

  // Reopen Six Degrees (resuming skips the intro) and complete it.
  await sixRow.click();
  await expect(page).toHaveURL(new RegExp(`/play/\\?n=${six}$`));
  const resumed = page.frameLocator('iframe[title="Daily puzzle"]');
  await resumed.getByText("The Wolf of Wall Street").tap();
  await resumed.getByRole("button", { name: /Barbie/ }).tap();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(`#${six} · 3 links · shortest trail!`);
  await dialog.getByRole("link", { name: /Browse all games/ }).click();

  // Browser now shows Won status, updated tally, and working filters.
  await expect(page).toHaveURL(/\/games\/$/);
  await expect(page.getByText("1/14 solved")).toBeVisible();
  await expect(sixRow).toContainText("Won · 3 links · shortest trail!");

  await page.getByRole("button", { name: "Finished (1)" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Six Degrees");

  await page.getByRole("button", { name: "To play (13)" }).click();
  await expect(rows).toHaveCount(13);

  await page.getByRole("button", { name: "All (14)" }).click();
  await expect(rows).toHaveCount(14);

  expect(consoleErrors).toEqual([]);
});
