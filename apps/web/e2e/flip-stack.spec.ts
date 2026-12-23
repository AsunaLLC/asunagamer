import { readFileSync } from "node:fs";
import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { type Board, boardOf, type Puzzle, resultOf, type State } from "../../../games/flip-stack/src/logic";
import { catalogPath, type DailyManifest, manifestPath, type SlotManifest } from "@purrhaps/core";
import { catalog, FROZEN_NOW, findGame, manifest, serveAsToday, TODAY } from "./queue";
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
  await expect(meter(game)).toContainText(`0 flips · Purrfect in ${L1.par} · ${L1.cap} left`);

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
  expect(expected).toMatchObject({ outcome: "won", perfect: false, score: 70 });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel);
  await expect(sheet).toContainText("Good");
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

test("Purrflip: out of scored flips is Knocked off, then the stack stays live to sort it, unscored", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const slot = await openAsToday(page, request);
  const board = boardOf(slot.puzzle as Puzzle);
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await start(game);
  // The bottom box back and forth: an even number of flips leaves the stack as it started.
  const bottom = board.puzzle.stack.length - 1;
  const wasted = Array.from({ length: board.cap }, () => bottom);
  await flips(game, board, wasted);
  const expected = resultOf({ flips: wasted }, board)!;
  expect(expected).toMatchObject({ outcome: "lost", score: 0, scoreLabel: "Out of tries", continues: true });
  // The result is in, in the bar: the sheet stays out of the way, and the stack keeps the player.
  const sheet = results(page);
  await expect(sheet).toContainText("Out of tries");
  await expect(page.locator(".results-body")).toBeHidden();
  await expect(game.locator(".kit-message")).toContainText("Out of scored flips. Keep going");
  await expect(meter(game)).not.toContainText("left");
  await expect(game.locator(".review")).toBeHidden();
  const stored = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("dg:v3:results") ?? "{}")) as { outcome: string; score: number }[]);
  await expect.poll(stored).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);

  // Giving up shows the fewest flips, and the stack stays live.
  await game.getByRole("button", { name: "Show the fewest flips" }).tap();
  const review = game.locator(".review");
  await expect(review).toContainText(`Fewest: ${board.par} flips`);
  await expect(row(game, 1)).toBeEnabled();

  // Mewtex's flips sort it, unscored.
  await flips(game, board, board.best, board.cap);
  await expect(review.locator(".kit-verdict-tag")).toContainText("Out of scored flips");
  await expect(review).toContainText(`Your flips: ${board.cap + board.par}, ${board.cap} scored`);
  await expect(row(game, 1)).toBeDisabled();
  // The result never changes and is never sent twice.
  expect(await stored()).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  // The sorted stack was saved: a reload shows it, done.
  const key = `dg:v3:state:${slot.puzzleId}`;
  // The last flip's state crosses from the game frame by message: wait for it before reloading.
  await expect
    .poll(() => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? "{}") as { flips?: unknown[] }).flips?.length, key))
    .toBe(board.cap + board.par);
  await page.reload();
  await expect(game.locator(".review .kit-verdict-tag")).toContainText("Out of scored flips", { timeout: 10_000 });
});
