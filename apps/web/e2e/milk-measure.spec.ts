/**
 * Milk Measure has no day in the queue yet, so it is played through the
 * random spin's level page (its first level), like the other new games.
 */
import { readFileSync } from "node:fs";
import { type FrameLocator, type Locator, type Page } from "@playwright/test";
import { boardOf, type Move, type Puzzle } from "../../../games/milk-measure/src/logic";
import { expect, test } from "./fixtures";
import { settled } from "./layout";
import { FROZEN_NOW } from "./queue";
import { collapseResults, results } from "./results";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const levels = JSON.parse(readFileSync(new globalThis.URL("../../../content/levels/milk-measure.json", import.meta.url), "utf8")) as {
  levels: { id: string; puzzle: unknown }[];
};
const level = levels.levels[0]!;
const board = boardOf(level.puzzle as Puzzle);
const URL = `/spin/?game=milk-measure&level=${level.id}`;

async function open(page: Page) {
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.goto(URL);
  return page.frameLocator('iframe[title="Random game"]');
}

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Milk Measure" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
}

const jug = (game: FrameLocator) => game.locator('[data-place-item="jug"]');
const sink = (game: FrameLocator) => game.locator('[data-place-target="sink"]');
const bowl = (game: FrameLocator, i: number) => game.locator(`[data-place-item="b${i}"]`);
const source = (game: FrameLocator, m: Move) => (m.from === "jug" ? jug(game) : bowl(game, m.from));
const dest = (game: FrameLocator, m: Move) => (m.to === "sink" ? sink(game) : bowl(game, m.to));
const meter = (game: FrameLocator) => game.locator(".meter");

/** Drag one thing onto another with the mouse (pointer events), the primary gesture. */
async function drag(page: Page, from: Locator, to: Locator) {
  await from.scrollIntoViewIfNeeded();
  await settled(page);
  const a = (await from.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  const b = (await to.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

/** Tap the source, then the destination: the fallback to dragging. */
async function tapMove(game: FrameLocator, m: Move) {
  await source(game, m).tap();
  await dest(game, m).tap();
}

test("Milk Measure: drag to fill and pour, refuse a no-op for free, resume, and measure it in the fewest moves", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const game = await open(page);
  await start(game);
  await expect(game.locator(".target-value")).toHaveText(String(board.target));
  await expect(meter(game)).toContainText(`0 moves`);
  await expect(meter(game)).toContainText(`Purrfect in ${board.par}`);
  await expect(meter(game)).toContainText(`${board.limit} left`);

  const [first, second, ...rest] = board.solution;
  // Drag the jug onto a bowl to fill it, then that bowl onto another to pour.
  await drag(page, source(game, first!), dest(game, first!));
  await expect(meter(game)).toContainText("1 move");
  await drag(page, source(game, second!), dest(game, second!));
  await expect(meter(game)).toContainText("2 moves");

  // A move that changes nothing costs nothing: the jug onto a full bowl is refused.
  const full = await game.locator(".bowl").evaluateAll((els) => els.findIndex((e) => /: (\d+) of \1\b/.test(e.getAttribute("aria-label") ?? "")));
  if (full >= 0) {
    await jug(game).tap();
    await bowl(game, full).tap();
    await expect(meter(game)).toContainText("2 moves");
    await jug(game).tap(); // put it down
  }

  // Mid-game reload: no intro, the bowls and the count are as they were.
  await page.waitForTimeout(300);
  await page.reload();
  await expect(meter(game)).toContainText("2 moves", { timeout: 10_000 });
  await expect(game.getByRole("dialog", { name: "How to play Milk Measure" })).toHaveCount(0);
  await expect(game.locator(".log .move")).toHaveCount(2);
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // The rest by tapping.
  for (const m of rest) await tapMove(game, m);

  const sheet = results(page);
  await expect(sheet).toContainText(`${board.par} moves (Purrfect in ${board.par})`, { timeout: 10_000 });
  await expect(sheet).toContainText("Purrfect");
  await collapseResults(page);
  const review = game.getByRole("region", { name: "Review" });
  await expect(review).toContainText(`Fewest: ${board.par} moves`);
  await expect(review.locator(".chip-hit")).toHaveCount(2);
  await expect(jug(game)).toBeDisabled();

  // (A finished spin reopens as a fresh board, so the finished reload is the daily's to test once Milk Measure has a day.)
  expect(errors).toEqual([]);
});

test("Milk Measure: running out of moves is Knocked off", async ({ page }) => {
  const game = await open(page);
  await start(game);
  const fill: Move = { from: "jug", to: 0 };
  const empty: Move = { from: 0, to: "sink" };
  for (let i = 0; i < board.limit; i++) await tapMove(game, i % 2 ? empty : fill);
  const sheet = results(page);
  await expect(sheet).toContainText("Out of tries", { timeout: 10_000 });
  await expect(sheet).toContainText("Knocked off");
  await collapseResults(page);
  await expect(game.getByRole("region", { name: "Review" })).toContainText("Fewest:");
});
