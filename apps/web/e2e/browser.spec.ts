import { expect, test } from "@playwright/test";
import { catalog, FROZEN_NOW } from "./queue";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

test("landing → game browser lists every published game, plays one, and tracks local status", async ({ page, request }) => {
  const { entries } = await catalog(request);
  const total = entries.length;
  const first = entries[0]!;
  const sixDegrees = entries.find((e) => e.title === "Six Degrees")!;
  const ranked = entries.find((e) => e.title === "Ranked")!;
  const n = sixDegrees.puzzleNumber;
  const consoleErrors: string[] = [];
  page.on("pageerror", (err) => consoleErrors.push(err.message));

  await page.goto("/");
  const browseLink = page.getByRole("link", { name: /Browse all games/ });
  await expect(browseLink).toBeVisible();
  await expect(browseLink).toContainText(`${total} games · Play any day`);
  await browseLink.click();

  await expect(page).toHaveURL(/\/games\/$/);
  await expect(page.getByRole("heading", { name: "All games" })).toBeVisible();
  await expect(page.getByText(`0/${total} solved`)).toBeVisible();

  const rows = page.locator(".game-list .game-row");
  await expect(rows).toHaveCount(total);

  // Verify no horizontal overflow on mobile.
  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(hasOverflow).toBe(false);

  // Check first and last games plus Today badge and unplayed status.
  const firstRow = page.locator('.game-row[data-puzzle-number="1"]');
  await expect(firstRow).toContainText("#1");
  await expect(firstRow).toContainText(first.title);
  await expect(firstRow).toContainText("Today");
  await expect(firstRow).toContainText("Not played");

  const sixDegreesRow = page.locator(`.game-row[data-puzzle-number="${n}"]`);
  await expect(sixDegreesRow).toContainText(`#${n}`);
  await expect(sixDegreesRow).toContainText("Six Degrees");
  await expect(sixDegreesRow).toContainText("Toy Story");
  await expect(sixDegreesRow).toContainText("Not played");

  const rankedRow = page.locator(`.game-row[data-puzzle-number="${ranked.puzzleNumber}"]`);
  await expect(rankedRow).toContainText(`#${ranked.puzzleNumber}`);
  await expect(rankedRow).toContainText("Ranked");
  await expect(rankedRow).toContainText("Not played");

  // Launch Six Degrees directly from the browser.
  await sixDegreesRow.click();
  await expect(page).toHaveURL(new RegExp(`/play/\\?n=${n}$`));
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", String(n));
  await expect(page.locator(".puzzle-meta")).toContainText(`#${n} · Six Degrees`);
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");

  // Make one move so state saves as in-progress, then return via topbar All games link.
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: "Start" }).tap();
  await game.getByText("Catch Me If You Can").tap();
  await expect.poll(() => page.evaluate((id) => localStorage.getItem(`dg:v3:state:${id}`), sixDegrees.game.id)).not.toBeNull();

  await page.getByRole("link", { name: "All games" }).click();
  await expect(page).toHaveURL(/\/games\/$/);
  await expect(sixDegreesRow).toContainText("In progress");

  // Reopen Six Degrees (resuming skips the intro) and complete it.
  await sixDegreesRow.click();
  await expect(page).toHaveURL(new RegExp(`/play/\\?n=${n}$`));
  const resumed = page.frameLocator('iframe[title="Daily puzzle"]');
  await resumed.getByText("The Wolf of Wall Street").tap();
  await resumed.getByRole("button", { name: /Barbie/ }).tap();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(`#${n} · 3 links · shortest trail!`);
  await dialog.getByRole("link", { name: /Browse all games/ }).click();

  // Browser now shows Won status, updated tally, and working filters.
  await expect(page).toHaveURL(/\/games\/$/);
  await expect(page.getByText(`1/${total} solved`)).toBeVisible();
  await expect(sixDegreesRow).toContainText("Won · 3 links · shortest trail!");
  await expect(sixDegreesRow).toContainText("Best: 100/100");

  await page.getByRole("button", { name: "Finished (1)" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Six Degrees");

  await page.getByRole("button", { name: `To play (${total - 1})` }).click();
  await expect(rows).toHaveCount(total - 1);

  await page.getByRole("button", { name: `All (${total})` }).click();
  await expect(rows).toHaveCount(total);

  expect(consoleErrors).toEqual([]);
});
