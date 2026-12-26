import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

/** Every element that scrolls on its own (other than the page itself), in the host and in each game frame. */
async function innerScrollers(page: Page): Promise<string[]> {
  const found: string[] = [];
  for (const frame of page.frames()) {
    const inFrame = await frame.evaluate((isHost) => {
      const out: string[] = [];
      const doc = document.scrollingElement ?? document.documentElement;
      // A game frame is as tall as the game: its document never scrolls.
      if (!isHost && doc.scrollHeight > doc.clientHeight + 1) out.push(`frame document ${doc.scrollHeight}/${doc.clientHeight}`);
      for (const el of document.querySelectorAll<HTMLElement>("body *")) {
        const style = getComputedStyle(el);
        const y = /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
        const x = /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
        if (x || y) out.push(`${el.tagName.toLowerCase()}.${el.className}`);
      }
      return out;
    }, frame === page.mainFrame());
    found.push(...inFrame.map((s) => (frame === page.mainFrame() ? s : `game: ${s}`)));
  }
  return found;
}

/** The page itself is what scrolls: it is taller than the screen. */
async function pageScrolls(page: Page) {
  return page.evaluate(() => document.scrollingElement!.scrollHeight > window.innerHeight);
}

test("on a 320×560 phone only the page scrolls: landing, browser, a long intro and review, and the results", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.locator("section.today")).toBeVisible();
  expect(await innerScrollers(page)).toEqual([]);
  await page.getByRole("button", { name: /Profile$/ }).click();
  await expect(page.getByRole("dialog", { name: "Your profile" })).toBeVisible();
  expect(await innerScrollers(page)).toEqual([]);

  await page.goto("/games/");
  await expect(page.locator(".game-row").first()).toBeVisible();
  expect(await pageScrolls(page)).toBe(true);
  expect(await innerScrollers(page)).toEqual([]);

  // Time Warp's intro and review are both taller than the screen: the frame grows and the page scrolls.
  await serveAsToday(page, request, "time-warp");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await expect(game.getByRole("dialog", { name: "How to play Time Warp" })).toBeVisible();
  await expect.poll(() => innerScrollers(page)).toEqual([]);
  expect(await pageScrolls(page)).toBe(true);
  await game.getByRole("button", { name: "Start" }).tap();
  // Time Warp takes two submissions; the dealt order is never right.
  await game.getByText("Submit order").tap();
  await game.getByText("Submit order").tap();

  const sheet = results(page);
  await expect(sheet.getByRole("region", { name: "Statistics" })).toBeVisible();
  await expect.poll(() => innerScrollers(page)).toEqual([]);

  await collapseResults(page);
  const review = game.getByRole("region", { name: "Your result" });
  await expect(review.locator(".tw-row")).toHaveCount(8);
  await expect.poll(() => innerScrollers(page)).toEqual([]);
  expect(await pageScrolls(page)).toBe(true);
  // The whole review is in the frame: scrolling the page reaches its last row.
  await page.evaluate(() => window.scrollTo(0, document.scrollingElement!.scrollHeight));
  await expect(review.locator(".tw-row").last()).toBeInViewport();
});
