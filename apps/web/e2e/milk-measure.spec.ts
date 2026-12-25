/**
 * Milk Measure: the gestures on the random spin's level page (its first level),
 * then the open-ended daily flow (no move limit, Show answer) as today's puzzle.
 */
import { readFileSync } from "node:fs";
import { type FrameLocator, type Locator, type Page } from "@playwright/test";
import { boardOf, type Move, type Puzzle, resultOf } from "../../../games/milk-measure/src/logic";
import { catalogPath, type DailyManifest, manifestPath, type SlotManifest } from "@purrhaps/core";
import { expect, test } from "./fixtures";
import { settled } from "./layout";
import { giveUpTwice, leaveBoard, showAnswer, storedResults } from "./open-ended";
import { catalog, findGame, FROZEN_NOW, manifest, serveAsToday, TODAY } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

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

  expect(errors).toEqual([]);
});

/**
 * Today's puzzle 1 is Milk Measure: its published daily through serveAsToday once
 * Mewtex has scheduled one, until then its first level served the same way.
 */
async function openAsToday(page: Page, request: Parameters<typeof serveAsToday>[1]): Promise<SlotManifest> {
  await page.clock.setFixedTime(FROZEN_NOW);
  if (await findGame(request, "milk-measure")) return serveAsToday(page, request, "milk-measure");
  const first = (await (await request.get(`/cdn/levels/milk-measure/${level.id}.json`)).json()) as { puzzle: SlotManifest };
  const today = await manifest(request, TODAY);
  const puzzles = [first.puzzle, ...today.puzzles.slice(0, 2)].map((p, i) => ({ ...p, slot: i + 1 }));
  const served: DailyManifest = { ...today, puzzles };
  const real = await catalog(request);
  const days = real.days.map((d) => (d.puzzleNumber === TODAY ? { ...d, puzzles: puzzles.map(({ rules: _r, puzzle: _p, ...summary }) => summary) } : d));
  await page.addInitScript(() => {
    if (window !== window.top) return;
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("purrhaps:cdn:")) sessionStorage.removeItem(key);
  });
  await page.route(`**/cdn/${manifestPath(TODAY)}`, (route) => route.fulfill({ json: served }));
  await page.route(`**/cdn/${catalogPath()}`, (route) => route.fulfill({ json: { ...real, days } }));
  return puzzles[0]!;
}

test("Milk Measure: a board left far past the old move limit carries on, and measuring it still scores", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const slot = await openAsToday(page, request);
  const today = boardOf(slot.puzzle as Puzzle);
  // Fill a bowl and empty it again, 60 moves in all: the bowls end empty.
  const before = Array.from({ length: 60 }, (_, i): Move => (i % 2 ? { from: 0, to: "sink" } : { from: "jug", to: 0 }));
  await leaveBoard(page, slot.puzzleId, { moves: before });
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await expect(meter(game)).toContainText(`60 moves Purrfect in ${today.par}`, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(results(page)).toHaveCount(0);
  expect(await storedResults(page)).toEqual([]);
  // The list keeps to the latest moves, says so, and fits a 320px screen.
  await expect(game.locator(".moves")).toContainText("The last 20 of 60 moves");
  await expect(game.locator(".moves .move")).toHaveCount(20);
  await expect(game.locator(".moves .move-n").last()).toHaveText("60");
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  for (const [i, m] of today.solution.entries()) {
    await tapMove(game, m);
    await expect(meter(game)).toContainText(`${60 + i + 1} moves`);
  }
  const expected = resultOf({ moves: [...before, ...today.solution] }, today)!;
  expect(expected.outcome).toBe("won");
  const sheet = results(page);
  await expect(sheet).toContainText("Cleared", { timeout: 10_000 });
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "won", score: expected.score, tries: expected.tries })]);
  expect(await sharedBody(page)).toBe(expected.shareBody);
});

test("Milk Measure: Show answer asks first in place, then ends the puzzle as Knocked off with the fewest moves", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openAsToday(page, request);
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await start(game);
  await tapMove(game, { from: "jug", to: 0 });
  await expect(meter(game)).toContainText("1 move ");

  await giveUpTwice(page, game);
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off", { timeout: 10_000 });
  await expect(sheet).toContainText("Gave up");
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);
  await collapseResults(page);
  const review = game.getByRole("region", { name: "Review" });
  await expect(review.locator(".review-head").first()).toContainText("Fewest:");
  await expect(review).toContainText("Your moves: 1");
  await expect(jug(game)).toBeDisabled();

  // Still over after a reload, and the next puzzle is open.
  await page.reload();
  await expect(review).toContainText("Fewest:", { timeout: 10_000 });
  await expect(showAnswer(game)).toBeHidden();
  await page.goto("/play/?p=2");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toBeVisible();
});
