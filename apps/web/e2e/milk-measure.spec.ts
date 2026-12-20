/**
 * Milk Measure has no day in the queue yet, so it is played through the
 * random spin's level page (its first level), like the other new games.
 */
import { readFileSync } from "node:fs";
import { type FrameLocator, type Locator, type Page } from "@playwright/test";
import { boardOf, type Move, type Puzzle, resultOf } from "../../../games/milk-measure/src/logic";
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

test("Milk Measure: out of scored moves is Knocked off, then the bowls stay live to measure it, unscored", async ({ page }) => {
  const game = await open(page);
  await start(game);
  const fill: Move = { from: "jug", to: 0 };
  const empty: Move = { from: 0, to: "sink" };
  const moves = Array.from({ length: board.limit }, (_, i) => (i % 2 ? empty : fill));
  for (const m of moves) await tapMove(game, m);
  const expected = resultOf({ moves }, board)!;
  expect(expected).toMatchObject({ outcome: "lost", score: 0, scoreLabel: "Out of tries", continues: true });
  // The result is in, in the bar: the sheet stays out of the way, and the bowls keep the player.
  const sheet = results(page);
  await expect(sheet).toContainText("Out of tries", { timeout: 10_000 });
  await expect(sheet).toContainText("Knocked off");
  await expect(page.locator(".results-body")).toBeHidden();
  await expect(game.locator(".kit-message")).toContainText("Out of scored moves. Keep going");
  await expect(meter(game)).toContainText(`${board.limit} moves`);
  await expect(meter(game)).not.toContainText("left");
  const review = game.getByRole("region", { name: "Review" });
  await expect(review).toBeHidden();
  const stored = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("dg:spin:v1:results") ?? "{}")) as { outcome: string; score: number }[]);
  await expect.poll(stored).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);

  // A player who'd rather not finish can see the answer; the bowls stay live.
  await game.getByRole("button", { name: "Show the fewest moves" }).tap();
  await expect(review).toContainText(`Fewest: ${board.par} moves`);
  await expect(review).toContainText("so far");
  await expect(game.getByRole("button", { name: "Show the fewest moves" })).toBeHidden();
  await expect(jug(game)).toBeEnabled();

  // Keep pouring, unscored: Mewtex's way measures it (the last move left the bowls empty).
  for (const m of board.solution) await tapMove(game, m);
  await expect(review).toContainText(`Out of scored moves: measured in ${board.limit + board.par} moves`);
  await expect(review).toContainText(`Fewest: ${board.par} moves`);
  await expect(game.locator(".kit-message")).toBeHidden();
  await expect(jug(game)).toBeDisabled();
  // The result never changes and is never sent twice.
  expect(await stored()).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);
  await expect(sheet).toContainText("Out of tries");
});
