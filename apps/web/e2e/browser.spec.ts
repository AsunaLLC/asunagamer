import { expect, test } from "./fixtures";
import { signInAs } from "./tiers";
import { pounce, type Puzzle as LadderPuzzle, resultOf, type State as LadderState } from "../../../games/shedding-season/src/logic";
import { catalog, FROZEN_NOW, manifest, reloadAfterSave } from "./queue";
import { results } from "./results";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

test("landing → browser lists every published day, plays one of its puzzles, and tracks local status", async ({ page, request, context }) => {
  // On an accounts export, days after today open only to the dev tier.
  await signInAs(context, "dev");
  const { days } = await catalog(request);
  const total = days.length;
  const first = days[0]!;
  // Shedding Season opens its day, so it can be played straight from the browser.
  const opener = days.find((d) => d.puzzles[0]?.game.id === "shedding-season");
  expect(opener, "a published day must open with Shedding Season").toBeTruthy();
  const n = opener!.puzzleNumber;
  const ladder = (await manifest(request, n)).puzzles[0]!.puzzle as LadderPuzzle;
  const words = ladder.rungs.map((r) => r.word);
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
  await expect(dayRow).toContainText("Shedding Season");
  await expect(dayRow).toContainText("Not played");

  // Launch the day from the browser: it opens on its first puzzle.
  await dayRow.click();
  await expect(page).toHaveURL(new RegExp(`/play/\\?n=${n}&p=1$`));
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", String(n));
  await expect(page.locator(".puzzle-meta")).toContainText(`#${n} · 1/3 · Shedding Season`);
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");

  // Make one move so state saves as in-progress, then return via the topbar's All days link.
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  const typeRung = async (frame: typeof game, i: number) => {
    await frame.getByRole("button", { name: new RegExp(`^Rung ${i + 1},`) }).tap();
    const box = frame.getByRole("textbox", { name: "Your word for the selected rung" });
    await box.fill(words[i]!);
    await box.press("Enter");
  };
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  await typeRung(game, 0);
  await reloadAfterSave(page, opener!.puzzles[0]!.puzzleId);

  await page.getByRole("link", { name: "All days", exact: true }).click();
  await expect(page).toHaveURL(/\/games\/$/);
  await expect(dayRow).toContainText("0/3 done");
  await expect(dayRow).toHaveAttribute("data-status", "in-progress");

  // Reopen the day (resuming skips the intro) and complete its first puzzle.
  await dayRow.click();
  const resumed = page.frameLocator('iframe[title="Daily puzzle"]');
  for (let i = 1; i < words.length; i++) await typeRung(resumed, i);

  const state = words.reduce<LadderState>((s, w, i) => pounce(s, ladder, 4, i, w), { pounces: [] });
  const sheet = results(page);
  await expect(sheet).toContainText(resultOf(state, ladder, 4)!.scoreLabel!);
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
