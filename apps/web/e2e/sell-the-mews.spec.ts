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

// ------------------------------------------------- the 2026-12-29 rules (rules: 2)

/** A made-up 21-month story under the new rules: never a real company, so nothing is spoiled. */
const months = Array.from({ length: 21 }, (_, i) => `${2030 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
const src = "https://en.wikipedia.org/wiki/Example";
const news = (m: number, text: string, tone: "good" | "bad") => ({ month: months[m]!, date: `${months[m]}-10`, text, tone, source: src });
const MADE_UP: Puzzle = {
  company: "Whisker Widgets",
  months,
  close: [40, 44, 49, 55, 61, 58, 47, 38, 33, 30, 34, 40, 47, 53, 50, 42, 36, 33, 37, 43, 48],
  chapters: [
    [news(1, "Whisker Widgets wins a big store order", "good"), news(3, "Record sales of the Yarn-o-Matic", "good"), news(5, "A Yarn-o-Matic recall is announced", "bad")],
    [news(8, "A new boss promises a fix", "good"), news(10, "Yarn-o-Matic 2 gets glowing reviews", "good"), news(13, "Investors cheer a big pet-chain deal", "good")],
    [news(14, "A rival cuts its prices", "bad"), news(16, "Sales slow in Europe", "bad"), news(18, "Whisker Widgets wins back a big customer", "good")],
  ],
  priceSource: "Made up for tests",
  rules: 2,
};

test("Sell the Mews (new rules): no move cap, a position badge, what each headline led to, and a share per move", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  await serveAsToday(page, request, "sell-the-mews", 1, MADE_UP);
  await page.goto("/");
  await page.getByRole("region", { name: "Sell the Mews" }).getByRole("link", { name: "Play" }).tap();
  const game = page.frameLocator("iframe");
  const intro = game.getByRole("dialog", { name: "How to play Sell the Mews" });
  await expect(intro).toBeVisible({ timeout: 10_000 });
  await expect(intro).toContainText("Most headlines point the way the price went next");
  await game.getByRole("button", { name: "Start" }).tap();

  await expect(game.getByText("You own the stock", { exact: true })).toBeVisible();
  await expect(game.getByText(/moves? left/)).toHaveCount(0);
  const cards = game.locator(".headline");
  // Follow every headline: sell on the recall, buy back on the new boss, sell on the price cut, buy back on the customer.
  await cards.nth(2).tap();
  await expect(cards.nth(2)).toContainText("Sell here");
  await game.getByRole("button", { name: "Play chapter", exact: true }).tap();
  await expect(game.getByText("You're in cash", { exact: true })).toBeVisible();
  // The story so far says what each headline led to.
  await expect(game.locator(".played-after").first()).toContainText("2 months later:");
  for (let i = 0; i < 3; i++) await cards.nth(i).tap(); // three taps in one chapter: no cap
  await expect(cards.nth(0)).toContainText("Buy back here");
  await expect(cards.nth(1)).toContainText("Sell here");
  await expect(cards.nth(2)).toContainText("Buy back here");
  await cards.nth(1).tap();
  await cards.nth(2).tap(); // keep only the buy back
  await game.getByRole("button", { name: "Play chapter", exact: true }).tap();
  await cards.nth(0).tap();
  await cards.nth(2).tap();
  await game.getByRole("button", { name: "Play the last chapter" }).tap();

  const sheet = results(page);
  await expect(sheet).toContainText("of best run");
  await expect(sheet).not.toContainText("Knocked off");
  const share = await sharedBody(page);
  expect(share.split("\n")[0]).toMatch(/^📉📈 [🟪🟧🟥]{4}$/u);
  expect(share).not.toContain("Whisker");
  await collapseResults(page);
  await expect(game.getByRole("region", { name: "Results review" }).locator(".move-row")).toHaveCount(4);
});
