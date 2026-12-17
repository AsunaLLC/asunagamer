import { expect, test } from "@playwright/test";
import { catalog, findGame, FROZEN_NOW, reloadAfterSave } from "./queue";
import { results } from "./results";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

test("landing → browser lists every published day, plays one of its puzzles, and tracks local status", async ({ page, request }) => {
  const { days } = await catalog(request);
  const total = days.length;
  const first = days[0]!;
  // Reel Prowl opens its day, so it can be played straight from the browser.
  const found = (await findGame(request, "six-degrees"))!;
  expect(found.slot.slot).toBe(1);
  const n = found.day.puzzleNumber;
  const consoleErrors: string[] = [];
  page.on("pageerror", (err) => consoleErrors.push(err.message));

  await page.goto("/");
  const browseLink = page.getByRole("link", { name: /Browse all days/ });
  await expect(browseLink).toBeVisible();
  await expect(browseLink).toContainText(`${total} days · ${total * 3} puzzles`);
  await browseLink.click();

  await expect(page).toHaveURL(/\/games\/$/);
  await expect(page.getByRole("heading", { name: "All days" })).toBeVisible();
  await expect(page.getByText(`0/${total} complete`)).toBeVisible();

  const rows = page.locator(".game-list .game-row");
  await expect(rows).toHaveCount(total);

  // Verify no horizontal overflow on mobile.
  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(hasOverflow).toBe(false);

  // The first day lists its three puzzles and is today.
  const firstRow = page.locator('.game-row[data-puzzle-number="1"]');
  await expect(firstRow).toContainText("#1");
  for (const p of first.puzzles) await expect(firstRow).toContainText(p.title);
  await expect(firstRow).toContainText("Today");
  await expect(firstRow).toContainText("Not played");
  if (first.note) await expect(firstRow).toContainText(first.note);

  const dayRow = page.locator(`.game-row[data-puzzle-number="${n}"]`);
  await expect(dayRow).toContainText(`#${n}`);
  await expect(dayRow).toContainText("Reel Prowl");
  await expect(dayRow).toContainText("Not played");

  // Launch the day from the browser: it opens on its first puzzle.
  await dayRow.click();
  await expect(page).toHaveURL(new RegExp(`/play/\\?n=${n}&p=1$`));
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", String(n));
  await expect(page.locator(".puzzle-meta")).toContainText(`#${n} · 1/3 · Reel Prowl`);
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");

  // Make one move so state saves as in-progress, then return via the topbar's All days link.
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: "Start" }).tap();
  await game.getByText("Galaxy Quest").tap();
  await reloadAfterSave(page, found.slot.puzzleId);

  await page.getByRole("link", { name: "All days", exact: true }).click();
  await expect(page).toHaveURL(/\/games\/$/);
  await expect(dayRow).toContainText("0/3 done");
  await expect(dayRow).toHaveAttribute("data-status", "in-progress");

  // Reopen the day (resuming skips the intro) and complete its first puzzle.
  await dayRow.click();
  const resumed = page.frameLocator('iframe[title="Daily puzzle"]');
  await resumed.getByText("Love Actually").tap();
  await resumed.getByText("About Time").tap();
  await resumed.getByRole("button", { name: /Barbie/ }).tap();

  const sheet = results(page);
  await expect(sheet).toContainText("4 picks · par 4");
  // The sheet doesn't repeat the top bar's way back to all days.
  await expect(sheet.getByRole("link", { name: /Browse all days/ })).toHaveCount(0);
  await page.getByRole("link", { name: "All days", exact: true }).click();

  // The browser shows the day's progress, and the day opens on its next puzzle.
  await expect(page).toHaveURL(/\/games\/$/);
  await expect(dayRow).toContainText("1/3 done");
  await expect(dayRow).toHaveAttribute("href", new RegExp(`/play/\\?n=${n}&p=2$`));

  await page.getByRole("button", { name: "Finished (0)" }).click();
  await expect(rows).toHaveCount(0);

  await page.getByRole("button", { name: `To play (${total})` }).click();
  await expect(rows).toHaveCount(total);

  await page.getByRole("button", { name: `All (${total})` }).click();
  await expect(rows).toHaveCount(total);

  expect(consoleErrors).toEqual([]);
});
