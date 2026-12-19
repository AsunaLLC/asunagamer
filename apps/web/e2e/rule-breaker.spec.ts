import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { matches, type Puzzle, resultOf, type State } from "../../../games/rule-breaker/src/logic";
import { settled } from "./layout";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:rule-breaker";
const MAX = 8;

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "rule-breaker");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, puzzle: manifest.puzzle as Puzzle };
}

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Rule Breaker" })).toBeVisible({ timeout: 10_000 });
  await game.getByRole("button", { name: "Start", exact: true }).tap();
}

const triesLeft = (game: FrameLocator) => game.locator(".tries-left");
const tile = (game: FrameLocator, i: number) => game.locator(`[data-place-item="m${i}"]`);

/** Tap a mystery tile, then tap a bin's title: the tap fallback for dragging. */
async function place(game: FrameLocator, i: number, follows: boolean) {
  await tile(game, i).tap();
  await game.locator(follows ? ".bin-follows .bin-title" : ".bin-breaks .bin-title").tap();
}

/** Scrolling parts other than the host page: the game frame's own document, or any box inside it. */
async function innerScrollers(page: Page): Promise<string[]> {
  return page.frames()[1]!.evaluate(() => {
    const out: string[] = [];
    const doc = document.scrollingElement ?? document.documentElement;
    if (doc.scrollHeight > doc.clientHeight + 1) out.push(`frame document ${doc.scrollHeight}/${doc.clientHeight}`);
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const style = getComputedStyle(el);
      const y = /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
      const x = /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
      if (x || y) out.push(`${el.tagName.toLowerCase()}.${el.className}`);
    }
    return out;
  });
}

const pageScrolls = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollHeight > window.innerHeight);

/** Drag a mystery tile onto a bin with the mouse; the host page scrolls, never the game. */
async function drag(page: Page, game: FrameLocator, i: number, follows: boolean) {
  const bin = game.locator(follows ? ".bin-follows" : ".bin-breaks");
  await bin.scrollIntoViewIfNeeded();
  await settled(page);
  const from = (await tile(game, i).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  let to = (await bin.boundingBox())!;
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  expect(await innerScrollers(page)).toEqual([]);
  await page.waitForTimeout(250); // let any edge scrolling settle before letting go
  to = (await bin.boundingBox())!;
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 2 });
  await page.mouse.up();
}

/** Change one option at a time until the built tile can be tested, then test it. */
async function testAnother(game: FrameLocator) {
  const button = game.locator(".step").first().locator(".kit-btn");
  for (const group of ["count", "fill", "color", "shape"]) {
    for (const option of await game.getByRole("group", { name: group }).getByRole("button").all()) {
      if (await button.isEnabled()) break;
      await option.tap();
    }
  }
  await button.tap();
}

async function savedState(page: Page): Promise<State> {
  return JSON.parse((await page.evaluate((k) => localStorage.getItem(k), STATE))!) as State;
}

test("Rule Breaker: test a tile, drag and tap to sort, a wrong sort costs three, resume, then crack it", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle } = await open(page, request);
  const truth = puzzle.mystery.map((t) => matches(puzzle.rule, t));
  await start(game);
  await settled(page);
  expect(await innerScrollers(page)).toEqual([]);
  expect(await pageScrolls(page)).toBe(true);

  await game.getByRole("button", { name: "Test this tile" }).tap();
  await expect(triesLeft(game)).toHaveText("7 tries left");
  await expect(game.locator(".step-note").first()).toContainText("the rule.");

  // One tile by drag, the rest by tap; the first one on the wrong side.
  const checkSort = game.getByRole("button", { name: "Check sort" });
  await expect(game.getByRole("button", { name: "Place 6 more tiles" })).toBeDisabled();
  await drag(page, game, 0, !truth[0]);
  await expect(game.locator(`.bin-${truth[0] ? "breaks" : "follows"} [data-place-item="m0"]`)).toHaveCount(1);
  for (let i = 1; i < truth.length; i++) await place(game, i, truth[i]!);
  await checkSort.tap();
  await expect(triesLeft(game)).toHaveText("4 tries left");
  await expect(game.locator(".kit-message")).toContainText("Not right");
  await expect(game.locator(".kit-message .kit-mark.wrong")).toHaveCount(1); // the red X
  await expect(game.getByRole("button", { name: "Already checked" })).toBeDisabled();

  // A reload keeps the tries and the last sort, with no intro.
  await expect.poll(async () => (await page.evaluate((k) => localStorage.getItem(k), STATE)) ?? "").toContain('"sort"');
  await page.reload();
  await expect(triesLeft(game)).toHaveText("4 tries left", { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.locator(".bin-follows [data-place-item], .bin-breaks [data-place-item]")).toHaveCount(6);
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await place(game, 0, truth[0]!);
  await checkSort.tap();
  await expect.poll(async () => (await savedState(page)).actions.length).toBe(3);

  const expected = resultOf(await savedState(page), puzzle, MAX);
  expect(expected).toMatchObject({ outcome: "won", tries: 5, scoreLabel: "5 tries · par 3", score: 80 });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".reveal")).toContainText(puzzle.explanation);
  await expect(game.locator(".answer.right")).toHaveCount(6);
  await expect(game.locator(".answer.right .kit-mark.right")).toHaveCount(6); // the purple paw
  // The whole review is in the frame and the page scrolls to its last tile.
  await expect.poll(() => innerScrollers(page)).toEqual([]);
  await game.locator(".answer").last().scrollIntoViewIfNeeded();
  await expect(game.locator(".answer").last()).toBeInViewport();
  await expect(game.locator(".step")).toHaveCount(2);
  await expect(game.locator(".step").first()).toBeHidden();
  await expect(game.locator(".kit-message")).toBeHidden();
  await expect(triesLeft(game)).toBeHidden();
  expect(errors).toEqual([]);
});

test("Rule Breaker is lost when two wrong sorts use up the tries", async ({ page, request }) => {
  const { game, puzzle } = await open(page, request);
  const truth = puzzle.mystery.map((t) => matches(puzzle.rule, t));
  await start(game);
  await testAnother(game);
  await testAnother(game);
  await expect(triesLeft(game)).toHaveText("6 tries left");
  for (let i = 0; i < truth.length; i++) await place(game, i, i === 0 ? !truth[i] : truth[i]!);
  await game.getByRole("button", { name: "Check sort" }).tap();
  await place(game, 1, !truth[1]);
  await game.getByRole("button", { name: "Check sort" }).tap();
  await expect.poll(async () => (await savedState(page)).actions.length).toBe(4);

  const expected = resultOf(await savedState(page), puzzle, MAX);
  expect(expected.outcome).toBe("lost");
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Out of tries");
  await collapseResults(page);
  await expect(game.locator(".answer.wrong")).toHaveCount(2);
  await expect(game.locator(".answer.wrong .kit-mark.wrong")).toHaveCount(2);
  // The results sheet owns the score and Mewtex's reaction: the game shows only its review.
  await expect(triesLeft(game)).toBeHidden();
  await expect(game.locator(".kit-message")).toBeHidden();
});

test("Rule Breaker: scrolling down to the sort section holds while the phone's address bar slides away and back", async ({ page, request }) => {
  const { game } = await open(page, request);
  await start(game);
  await settled(page);
  const sort = game.locator(".sort-area");
  const scrollY = () => page.evaluate(() => Math.round(window.scrollY));

  await page.mouse.wheel(0, 600);
  await expect.poll(scrollY).toBeGreaterThan(300);
  await settled(page);
  const down = await scrollY();
  await expect(sort).toBeInViewport();

  // Scrolling down hides the address bar (the screen grows), scrolling on shows it again: the game
  // refits each time, and the page must never get shorter under the player and pull them back up.
  for (const height of [616, 560]) {
    await page.setViewportSize({ width: 320, height });
    await page.waitForTimeout(800);
    expect(await scrollY()).toBe(down);
    await expect(sort).toBeInViewport();
  }
});
