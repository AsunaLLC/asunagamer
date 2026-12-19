import { type FrameLocator, type Page } from "@playwright/test";
import { analyse, headlineMonths, monthName, type Puzzle } from "../../../games/sell-the-mews/src/logic";
import { expect, test } from "./fixtures";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "sell-the-mews");
  const puzzle = manifest.puzzle as Puzzle;
  await page.goto("/");
  await page.getByRole("region", { name: "Sell the Mews" }).getByRole("link", { name: "Play" }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  const game = page.frameLocator("iframe");
  const intro = game.getByRole("dialog", { name: "How to play Sell the Mews" });
  await expect(intro).toBeVisible({ timeout: 10_000 });
  await expect(intro.getByRole("figure", { name: "Demo" })).toBeVisible();
  await game.getByRole("button", { name: "Start" }).tap();
  return { game, puzzle };
}

/** The headline card for story month m. */
const card = (game: FrameLocator, p: Puzzle, m: number) => {
  const h = p.chapters.flat()[headlineMonths(p).flat().indexOf(m)]!;
  return game.getByRole("button", { name: `${monthName(h.month)}: ${h.text}.`, exact: false });
};

async function playChapter(game: FrameLocator, last: boolean) {
  await game.getByRole("button", { name: last ? "Play the last chapter" : "Play chapter", exact: true }).tap();
}

async function reloadAfterSave(page: Page) {
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v3:state:sell-the-mews"))).not.toBeNull();
  await page.reload();
}

test("Sell the Mews: plan each chapter from its headlines, resume after reload, and match the best run", async ({ page, request }) => {
  const { game, puzzle } = await open(page, request);
  const a = analyse(puzzle);
  const months = headlineMonths(puzzle);

  await expect(game.getByRole("heading", { name: /Chapter 1 of 3/ })).toBeVisible();
  await expect(game.getByText("3 moves left", { exact: true })).toBeVisible();
  await expect(game.locator(".headline")).toHaveCount(puzzle.chapters[0]!.length);

  for (let c = 0; c < 3; c++) {
    await expect(game.getByRole("heading", { name: new RegExp(`Chapter ${c + 1} of 3`) })).toBeVisible();
    const before = a.bestPlan.filter((m) => m < months[c]![0]!).length;
    for (const [i, m] of a.bestPlan.entries()) {
      if (!months[c]!.includes(m)) continue;
      const b = card(game, puzzle, m);
      await b.tap();
      await expect(b).toHaveAttribute("aria-pressed", "true");
      await expect(b).toContainText(i % 2 === 0 ? "Sell here" : "Buy back here");
    }
    const picked = a.bestPlan.filter((m) => months[c]!.includes(m)).length;
    const left = 3 - before - picked;
    await expect(game.getByText(`${left} ${left === 1 ? "move" : "moves"} left`, { exact: true })).toBeVisible();
    await playChapter(game, c === 2);
    if (c === 0) {
      // A played chapter survives a reload, with no intro.
      await reloadAfterSave(page);
      await expect(game.getByRole("dialog")).toHaveCount(0);
      await expect(game.getByRole("heading", { name: /Chapter 2 of 3/ })).toBeVisible();
      await expect(game.getByRole("heading", { name: "The story so far" })).toBeVisible();
    }
  }

  const sheet = results(page);
  await expect(sheet).toContainText("100% of best run");
  await expect(sheet).toContainText("Purrfect");
  const share = await sharedBody(page);
  expect(share).toContain("Caught the whole run.");
  expect(share).not.toContain(puzzle.company);
  await collapseResults(page);

  const review = game.getByRole("region", { name: "Results review" });
  await expect(review.getByRole("heading", { name: "How the story went" })).toBeVisible();
  await expect(review.locator(".move-row")).toHaveCount(a.bestPlan.length);
  await expect(review.locator(".move-row .kit-mark.right").first()).toBeVisible();
  await expect(review).toContainText("Quandl WIKI Prices");
  await expect(review).toContainText("not investment advice");
  // The results sheet owns the score line; the game doesn't repeat it.
  await expect(game.getByText("100% of best run", { exact: true })).toHaveCount(0);

  await page.reload();
  await expect(sheet).toContainText("100% of best run");
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await collapseResults(page);
  await expect(review.locator(".move-row")).toHaveCount(a.bestPlan.length);
});

test("Sell the Mews: holding all the way is no better than chance, and the move budget holds", async ({ page, request }) => {
  const { game, puzzle } = await open(page, request);
  const a = analyse(puzzle);
  const cards = game.locator(".headline");

  // Three picks use every move: the other headlines lock until one is undone. Picking never scrolls the page.
  await cards.nth(2).scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const scrollY = await page.evaluate(() => window.scrollY);
  for (let i = 0; i < 3; i++) await cards.nth(i).tap();
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  await expect(game.getByText("0 moves left", { exact: true })).toBeVisible();
  await expect(cards.nth(3)).toBeDisabled();
  await expect(cards.nth(1)).toContainText("Buy back here");
  for (let i = 0; i < 3; i++) await cards.nth(i).tap();
  await expect(game.getByText("3 moves left", { exact: true })).toBeVisible();
  await expect(cards.nth(3)).toBeEnabled();

  // Playing a chapter brings its freshly drawn chart on screen.
  await page.waitForTimeout(400);
  await playChapter(game, false);
  await expect(game.locator(".chart")).toBeInViewport();
  for (let c = 1; c < 3; c++) await playChapter(game, c === 2);
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText(`${a.holdPercent}% of best run`);
  await collapseResults(page);
  await expect(game.getByRole("region", { name: "Results review" })).toContainText("You held the stock the whole way.");
});
