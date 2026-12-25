import { readFileSync } from "node:fs";
import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { type Board, boardOf, type Puzzle, resultOf, type State } from "../../../games/flip-stack/src/logic";
import { catalogPath, type DailyManifest, manifestPath, type SlotManifest } from "@purrhaps/core";
import { giveUpTwice, leaveBoard, showAnswer, storedResults } from "./open-ended";
import { catalog, FROZEN_NOW, findGame, finished, manifest, seedResults, serveAsToday, TODAY } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const LEVELS = JSON.parse(readFileSync(new URL("../../../content/levels/flip-stack.json", import.meta.url), "utf8")) as {
  levels: { id: string; puzzle: Puzzle }[];
};
const L1 = boardOf(LEVELS.levels[0]!.puzzle);

const row = (game: FrameLocator, k: number) => game.locator(".stack .row").nth(k);
const meter = (game: FrameLocator) => game.locator(".meter");

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Purrflip" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
}

/** Tap the boxes for `flips`, waiting for each flip to land. */
async function flips(game: FrameLocator, board: Board, ks: readonly number[], from = 0) {
  for (const [i, k] of ks.entries()) {
    await row(game, k).tap();
    const used = from + i + 1;
    await expect(meter(game)).toContainText(`${used} ${used === 1 ? "flip" : "flips"} · Purrfect in`);
  }
}

async function openLevel(page: Page) {
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.goto("/spin/?game=flip-stack&level=l1");
  return page.frameLocator('iframe[title="Random game"]');
}

test("Purrflip: intro, flips animate, a top-box tap is free, reload mid-game resumes, the fewest flips is Purrfect with a review", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const game = await openLevel(page);
  await start(game);
  await expect(game.locator(".stack .row")).toHaveCount(L1.puzzle.stack.length);
  await expect(meter(game)).toContainText(`0 flips · Purrfect in ${L1.par}`);

  // The top box has nothing on it: no flip, no cost.
  await row(game, 0).tap();
  await expect(game.locator(".kit-message")).toContainText("Tap a box lower down");
  await expect(meter(game)).toContainText("0 flips");

  // Every box is a 44px target, and nothing spills sideways at 320 wide.
  const h = await row(game, 1).boundingBox();
  expect(h!.height).toBeGreaterThanOrEqual(44);
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const half = Math.ceil(L1.best.length / 2);
  await flips(game, L1, L1.best.slice(0, half));
  await page.reload();
  await expect(meter(game)).toContainText(`${half} ${half === 1 ? "flip" : "flips"} · Purrfect in ${L1.par}`, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await flips(game, L1, L1.best.slice(half), half);

  const expected = resultOf({ flips: [...L1.best] }, L1)!;
  expect(expected).toMatchObject({ outcome: "won", perfect: true });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel);
  await expect(sheet).toContainText("Purrfect");
  await collapseResults(page);
  const review = game.locator(".review");
  await expect(review).toContainText("Purrfect");
  await expect(review).toContainText(`Fewest: ${L1.par} flips`);
  await expect(review.locator(".strip").first().locator(".strip-step")).toHaveCount(L1.best.length + 1);
  await expect(row(game, 1)).toBeDisabled();
  expect(errors).toEqual([]);
});

/**
 * Today's puzzle 1 is Purrflip: its published daily through serveAsToday once
 * Mewtex has scheduled one, until then its first level served the same way.
 */
async function openAsToday(page: Page, request: Parameters<typeof serveAsToday>[1]): Promise<SlotManifest> {
  await page.clock.setFixedTime(FROZEN_NOW);
  if (await findGame(request, "flip-stack")) return serveAsToday(page, request, "flip-stack");
  const level = (await (await request.get("/cdn/levels/flip-stack/l1.json")).json()) as { puzzle: SlotManifest };
  const today = await manifest(request, TODAY);
  const puzzles = [level.puzzle, ...today.puzzles.slice(0, 2)].map((p, i) => ({ ...p, slot: i + 1 }));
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

test("Purrflip as today's puzzle: win over the fewest flips, share a spoiler-free card, and reopen to the review", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const slot = await openAsToday(page, request);
  const board = boardOf(slot.puzzle as Puzzle);
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await start(game);
  // Two flips of the bottom box cancel out, then the fewest: 2 over Purrfect.
  const bottom = board.puzzle.stack.length - 1;
  const plan = [bottom, bottom, ...board.best];
  await flips(game, board, plan);
  const state: State = { flips: plan };
  const expected = resultOf(state, board)!;
  expect(expected).toMatchObject({ outcome: "won", perfect: false, score: 85 });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel);
  await expect(sheet).toContainText("Great");
  const card = await sharedBody(page);
  expect(card).toBe(expected.shareBody);
  expect(card).not.toContain(board.puzzle.stack.join(""));

  // Reopened finished: no intro, the review, and the same result.
  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel, { timeout: 10_000 });
  await collapseResults(page);
  await expect(game.locator(".review")).toContainText("2 over Purrfect");
  await expect(game.getByRole("dialog")).toHaveCount(0);
});

test("Purrflip: a board left far past the old flip limit carries on, and sorting it still scores", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const slot = await openAsToday(page, request);
  const board = boardOf(slot.puzzle as Puzzle);
  const bottom = board.puzzle.stack.length - 1;
  const before = Array.from({ length: 60 }, () => bottom);
  await leaveBoard(page, slot.puzzleId, { flips: before });
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await expect(meter(game)).toContainText(`60 flips · Purrfect in ${board.par}`, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(results(page)).toHaveCount(0);
  expect(await storedResults(page)).toEqual([]);

  await flips(game, board, board.best, 60);
  const expected = resultOf({ flips: [...before, ...board.best] }, board)!;
  expect(expected.outcome).toBe("won");
  const sheet = results(page);
  await expect(sheet).toContainText("Cleared");
  await expect(sheet).toContainText(expected.scoreLabel);
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "won", score: expected.score, tries: expected.tries })]);
  expect(await sharedBody(page)).toBe(expected.shareBody);
});

test("Purrflip: Show answer asks first in place, then ends the puzzle as Knocked off with the fewest flips", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openAsToday(page, request);
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await start(game);
  await row(game, 2).tap();
  await expect(meter(game)).toContainText("1 flip ·");

  await giveUpTwice(page, game);
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Gave up");
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);
  await collapseResults(page);
  await expect(game.locator(".review")).toContainText("Fewest:");
  await expect(row(game, 1)).toBeDisabled();

  // Still over after a reload, and the next puzzle is open.
  await page.reload();
  await expect(game.locator(".review")).toContainText("Fewest:", { timeout: 10_000 });
  await expect(showAnswer(game)).toBeHidden();
  await page.goto("/play/?p=2");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toBeVisible();
});

test("Purrflip: a loss saved under the old flip limit stands, and its board can still be sorted", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const slot = await openAsToday(page, request);
  const board = boardOf(slot.puzzle as Puzzle);
  const before = Array.from({ length: board.cap }, () => board.puzzle.stack.length - 1);
  await leaveBoard(page, slot.puzzleId, { flips: before });
  await page.goto("/");
  await seedResults(page, [
    finished(TODAY, 1, slot.game.id, { puzzleId: slot.puzzleId, outcome: "lost", tries: board.cap, maxTries: 18, score: 0, perfect: false, scoreLabel: "Out of tries" }),
  ]);
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await expect(results(page)).toContainText("Out of tries", { timeout: 10_000 });
  await collapseResults(page);
  await flips(game, board, board.best, board.cap);
  await expect(game.locator(".review")).toContainText(`Your flips: ${board.cap + board.par}`);
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);
  // Every flip after the loss was saved: a reload shows the sorted stack.
  await expect
    .poll(() => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? "{}") as { flips?: unknown[] }).flips?.length, `dg:v3:state:${slot.puzzleId}`))
    .toBe(board.cap + board.par);
});
