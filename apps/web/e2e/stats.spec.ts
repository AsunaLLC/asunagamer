import { dateForPuzzleNumber, type PuzzleResult } from "@purrhaps/core";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { catalog, FROZEN_NOW, finished, seedResults } from "./queue";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Puzzle #3's day, so two earlier days can be on the record. */
const DAY_THREE = new Date(FROZEN_NOW.getTime() + 2 * DAY_MS);

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

/** Results for these days of the real queue, scored in slot order (0 is a loss). */
async function seed(page: Page, request: Parameters<typeof catalog>[0], days: Record<number, number[]>) {
  const queue = await catalog(request);
  const results: PuzzleResult[] = [];
  for (const [n, scores] of Object.entries(days)) {
    const day = queue.days.find((d) => d.puzzleNumber === Number(n))!;
    scores.forEach((score, i) => {
      const slot = day.puzzles[i]!;
      results.push(
        finished(Number(n), slot.slot, slot.game.id, {
          puzzleId: slot.puzzleId,
          score,
          perfect: score === 100,
          outcome: score === 0 ? "lost" : "won",
        }),
      );
    });
  }
  await seedResults(page, results);
}

function stats(page: Page) {
  return page.getByRole("region", { name: "Statistics" });
}

test("the stats count up into view and show the Purr Meter trend and personal bests", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.setFixedTime(DAY_THREE);
  await page.goto("/");
  // Day 1: 100, 100, 90 (Great, 290). Day 2: a Purrfect sweep. Today: nothing yet.
  await seed(page, request, { 1: [100, 100, 90], 2: [100, 100, 100] });
  const section = stats(page);
  await expect(section).toBeAttached();
  const played = section.getByTestId("stat-played");
  // Off screen, the tiles wait at 0, already as wide as their final value.
  await expect(played).toHaveText("0");
  const width = await played.evaluate((el) => el.getBoundingClientRect().width);
  await section.scrollIntoViewIfNeeded();
  await expect(played).toHaveText("6");
  expect(await played.evaluate((el) => el.getBoundingClientRect().width)).toBe(width);
  await expect(section.getByTestId("stat-winrate")).toHaveText("100");
  await expect(section.getByTestId("stat-purrfects")).toHaveText("5");

  // The landing swaps the score tiers for the trend and two trophies.
  await expect(section.locator(".score-tiers")).toHaveCount(0);
  const trend = section.getByTestId("meter-trend");
  await expect(trend).toHaveAttribute("aria-label", "Purr Meter totals for the last 3 days. 2 of 2 full days beat Mewtex.");
  await expect(trend.locator(".trend-dot")).toHaveCount(2);
  await expect(trend.locator(".trend-dot").first()).toHaveAttribute("data-tier", "great");
  await expect(trend.locator(".trend-gap")).toHaveCount(1);

  const bestDay = section.getByTestId("best-day");
  await expect(bestDay.locator(".best-value")).toHaveText("300/300");
  await expect(bestDay.locator(".tier-pill")).toHaveText("Purrfect");
  // Day 2's date, as the profile shows it (en-US, Seattle calendar).
  await expect(bestDay).toContainText(
    new Date(`${dateForPuzzleNumber(2)}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }),
  );
  const run = section.getByTestId("best-run");
  await expect(run.locator(".best-value")).toHaveText("3 in a row");
  await expect(run).toContainText("Still going");

  // The history stays below.
  await expect(page.getByRole("heading", { name: "Earlier games" })).toBeVisible();
});

test("a new player gets friendly placeholders, and reduced motion shows the numbers at once", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 560 });
  await page.clock.setFixedTime(DAY_THREE);
  await page.goto("/");
  await seed(page, request, { 3: [72] });
  const section = stats(page);
  // No scrolling needed: nothing counts.
  await expect(section.getByTestId("stat-played")).toHaveText("1");
  await expect(section.getByTestId("best-day")).toContainText("Not yet");
  await expect(section.getByTestId("best-day")).toContainText("Finish all three in a day");
  await expect(section.getByTestId("best-run")).toContainText("Score 100 to start one");
  await expect(section.getByTestId("meter-trend")).toHaveAttribute("aria-label", /Finish all three in a day to beat Mewtex/);
  await section.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
