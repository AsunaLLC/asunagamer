import type { Page } from "@playwright/test";
import { puzzleNumberAt } from "@purrhaps/core";
import { axeViolations } from "./axe";
import { ACCOUNTS_BUILD, expect, test } from "./fixtures";
import { catalog, FROZEN_NOW } from "./queue";
import { asksForTier, signInAs, type Tier } from "./tiers";

// Two days after puzzle #1, so there are past days, today, and days after today.
const NOW = new Date(FROZEN_NOW.getTime() + 2 * 86_400_000);
const TODAY = puzzleNumberAt(NOW);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

/** Sign in as `tier` and open the home page; skips on a guest-only export. */
async function homeAs(page: Page, tier: Tier) {
  await signInAs(page.context(), tier);
  test.skip(!(await asksForTier(page, () => page.goto("/"))), "Guest-only export");
}

/** The landing's "Browse all days" count. */
async function expectDayCount(page: Page, n: number) {
  const sub = page.locator(".browse-banner", { hasText: "Browse all days" }).locator(".browse-banner-sub");
  await expect(sub).toHaveText(`${n} days · ${n * 3} puzzles`);
}

async function listedDays(page: Page): Promise<number[]> {
  await page.goto("/games/");
  const rows = page.locator(".game-list .game-row");
  await expect(rows.first()).toBeVisible();
  return (await rows.evaluateAll((els) => els.map((el) => Number(el.getAttribute("data-puzzle-number"))))).sort((a, b) => a - b);
}

async function expectNotReady(page: Page, n: number, query = "") {
  await page.goto(`/play/?n=${n}${query}`);
  await expect(page.getByText(`Puzzle #${n} isn't ready yet.`)).toBeVisible();
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveCount(0);
}

/** /all-games/ says it isn't available, without ever asking for the list of days. */
async function expectAllGamesClosed(page: Page) {
  const asked: string[] = [];
  page.on("request", (r) => {
    if (/\/cdn\/(daily|levels)\/catalog\.json/.test(r.url())) asked.push(r.url());
  });
  await page.goto("/all-games/");
  await expect(page.getByTestId("all-games-unavailable")).toBeVisible();
  await expect(page.locator(".game-index-card")).toHaveCount(0);
  expect(asked).toEqual([]);
  expect(await axeViolations(page, { exclude: ["iframe"] })).toEqual([]);
}

for (const tier of ["free", "premium"] as const) {
  test(`${tier}: All days stops at today, later days and Browse all games stay closed`, async ({ page, request }) => {
    const { days } = await catalog(request);
    expect(days.length).toBeGreaterThan(TODAY);
    await homeAs(page, tier);
    await expectDayCount(page, TODAY);
    await expect(page.getByTestId("all-games-link")).toHaveCount(0);

    if (tier === "premium") {
      // Premium: every day up to today, none after.
      expect(await listedDays(page)).toEqual(days.filter((d) => d.puzzleNumber <= TODAY).map((d) => d.puzzleNumber));
      await expect(page.locator("[data-upcoming]")).toHaveCount(0);
    } else {
      // Free: All days is Premium, so no list at all.
      await page.goto("/games/");
      await expect(page.locator("[data-premium-gate]")).toBeVisible();
      await expect(page.locator(".game-list .game-row")).toHaveCount(0);
    }

    // Not even by URL, with or without ?unlock=1.
    await expectNotReady(page, TODAY + 1);
    await expectNotReady(page, TODAY + 1, "&p=2&unlock=1");
    // ?unlock=1 doesn't skip the order of today's puzzles either.
    await page.goto(`/play/?n=${TODAY}&p=2&unlock=1`);
    await expect(page.getByText("Finish puzzle 1 first")).toBeVisible();

    await expectAllGamesClosed(page);
  });
}

test.describe("guest", () => {
  test.use({ player: "guest" });

  test("days after today and Browse all games stay closed on an accounts export", async ({ page }) => {
    test.skip(!ACCOUNTS_BUILD, "Guest-only export");
    await page.goto("/");
    await expect(page.getByTestId("all-games-link")).toHaveCount(0);
    await expectNotReady(page, TODAY + 1);
    await expectAllGamesClosed(page);
  });
});

test("dev: every published day, any puzzle in any order, and Browse all games", async ({ page, request }) => {
  const { days } = await catalog(request);
  const last = days.at(-1)!.puzzleNumber;
  expect(last).toBeGreaterThan(TODAY);
  await homeAs(page, "dev");
  await expectDayCount(page, days.length);
  await expect(page.getByTestId("all-games-link")).toBeVisible();

  expect(await listedDays(page)).toEqual(days.map((d) => d.puzzleNumber));
  await expect(page.locator(`.game-row[data-puzzle-number="${last}"]`)).toHaveAttribute("data-upcoming", "true");
  await expect(page.locator(`.game-row[data-puzzle-number="${TODAY}"]`)).not.toHaveAttribute("data-upcoming", /.*/);

  // A day after today opens, and ?unlock=1 skips straight to its second puzzle.
  await page.goto(`/play/?n=${last}`);
  await expect(page.locator('iframe[title="Daily puzzle"]')).toBeVisible();
  await page.goto(`/play/?n=${last}&p=2`);
  await expect(page.getByText("Finish puzzle 1 first")).toBeVisible();
  await page.goto(`/play/?n=${last}&p=2&unlock=1`);
  await expect(page.locator("main[data-slot]")).toHaveAttribute("data-slot", "2");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toBeVisible();

  await page.goto("/");
  await page.getByTestId("all-games-link").click();
  await expect(page).toHaveURL(/\/all-games\/$/);
  await expect(page.getByRole("heading", { name: "All games" })).toBeVisible();
  const lastGame = days.at(-1)!.puzzles[0]!.game.id;
  const pill = page.locator(`.game-index-card[data-game-id="${lastGame}"] a[data-daily="${last}"]`).first();
  await expect(pill).toHaveAttribute("href", /unlock=1/);
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  expect(await axeViolations(page, { exclude: ["iframe"] })).toEqual([]);
});

test("an unknown or failing dev check reads as not dev", async ({ page }) => {
  await signInAs(page.context(), "premium");
  await page.context().route("**/rest/v1/rpc/is_dev*", (route) =>
    route.fulfill({ status: 404, json: { code: "PGRST202", message: "Could not find the function public.is_dev" } }),
  );
  test.skip(!(await asksForTier(page, () => page.goto("/"))), "Guest-only export");
  await expectDayCount(page, TODAY);
  await expect(page.getByTestId("all-games-link")).toHaveCount(0);
  await expectNotReady(page, TODAY + 1);
  await expectAllGamesClosed(page);
});
