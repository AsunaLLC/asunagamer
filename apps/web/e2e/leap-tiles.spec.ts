import { type APIRequestContext, type FrameLocator, type Page } from "@playwright/test";
import { catalogPath, type DailyManifest, levelManifestPath, type LevelManifest, manifestPath, type SlotManifest } from "@purrhaps/core";
import { expect, test } from "./fixtures";
import { type Board, boardOf, landings, type Puzzle, resultOf, shortestRoute, type State, UNDO } from "../../../games/leap-tiles/src/logic";
import { settled } from "./layout";
import { giveUpTwice, leaveBoard, showAnswer, storedResults } from "./open-ended";
import { catalog, findGame, finished, FROZEN_NOW, manifest, seedResults, serveAsToday, TODAY } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const GAME = "leap-tiles";

/**
 * Purrhop as puzzle 1 of today: its first published daily when Mewtex has
 * scheduled one (serveAsToday), otherwise its first level served the same way.
 */
async function serveToday(page: Page, request: APIRequestContext): Promise<SlotManifest> {
  if (await findGame(request, GAME)) return serveAsToday(page, request, GAME);
  const level = (await (await request.get(`/cdn/${levelManifestPath(GAME, "l1")}`)).json()) as LevelManifest;
  const today = await manifest(request, TODAY);
  const target: SlotManifest = { ...level.puzzle, slot: 1, puzzleId: GAME };
  const puzzles = [target, ...today.puzzles.filter((p) => p.game.id !== GAME)].slice(0, 3).map((p, i) => ({ ...p, slot: i + 1 }));
  const served: DailyManifest = { ...today, puzzles };
  const real = await catalog(request);
  const days = real.days.map((d) =>
    d.puzzleNumber === TODAY ? { ...d, puzzles: puzzles.map(({ rules: _r, puzzle: _p, ...summary }) => summary) } : d,
  );
  await page.addInitScript(() => {
    if (window !== window.top) return;
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("purrhaps:cdn:")) sessionStorage.removeItem(key);
  });
  await page.route(`**/cdn/${manifestPath(TODAY)}`, (route) => route.fulfill({ json: served }));
  await page.route(`**/cdn/${catalogPath()}`, (route) => route.fulfill({ json: { ...real, days } }));
  return target;
}

/** Serve Purrhop as today's first puzzle without opening it yet. */
async function serve(page: Page, request: APIRequestContext) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const slot = await serveToday(page, request);
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { slot, game, board: boardOf(slot.puzzle as Puzzle), key: `dg:v3:state:${slot.puzzleId}` };
}

async function open(page: Page, request: APIRequestContext) {
  const served = await serve(page, request);
  await page.goto("/play/?p=1");
  return served;
}

const tile = (game: FrameLocator, c: number) => game.locator(`.board [data-cell="${c}"]`);
const meter = (game: FrameLocator) => game.locator(".meter");

async function start(page: Page, game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Purrhop" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  await settled(page);
}

/** Only the landings the rules allow are tappable. */
async function expectTargets(game: FrameLocator, board: Board, at: number) {
  const want = landings(board.numbers, board.size, at).sort((a, b) => a - b);
  const got = await game.locator(".board .tile.target").evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.cell)));
  expect(got.sort((a, b) => a - b)).toEqual(want);
  await expect(game.locator(".board .tile:enabled")).toHaveCount(want.length);
}

test("Purrhop: tap ringed tiles to the fish in the fewest jumps, resume mid-way, review on reload", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, board, key } = await open(page, request);
  await start(page, game);
  const route = shortestRoute(board);
  await expectTargets(game, board, board.start);
  await expect(meter(game)).toContainText(`0 jumps · Purrfect in ${board.par}`);
  await expect(game.getByRole("button", { name: "Undo" })).toBeDisabled();

  // Half the shortest route, then reload: no intro, same spot.
  const half = Math.ceil(board.par / 2);
  for (let i = 1; i <= half; i++) {
    await tile(game, route[i]!).tap();
    await expect(meter(game)).toContainText(`${i} ${i === 1 ? "jump" : "jumps"} · Purrfect in ${board.par}`);
  }
  await expect.poll(() => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? "{}") as Partial<State>).moves?.length, key)).toBe(half);
  await page.reload();
  await expect(meter(game)).toContainText(`${half} jumps · Purrfect in ${board.par}`, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(tile(game, route[half]!)).toHaveClass(/\bcat\b/);
  await expectTargets(game, board, route[half]!);
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  for (let i = half + 1; i < route.length; i++) await tile(game, route[i]!).tap();
  const expected = resultOf({ moves: route.slice(1) }, board)!;
  expect(expected).toMatchObject({ outcome: "won", perfect: true, scoreLabel: `${board.par} jumps (Purrfect in ${board.par})` });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".review .kit-verdict")).toContainText("Purrfect");
  await expect(game.locator(".buttons")).toBeHidden();
  await expect(game.locator(".board .tile:enabled")).toHaveCount(0);

  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel!, { timeout: 10_000 });
  await collapseResults(page);
  await expect(game.locator(".review")).toContainText(`A shortest route: ${board.par} jumps`);
  expect(errors).toEqual([]);
});

/** `n` jumps out from the start, each undone: the cat is back where it began. */
const wander = (board: Board, n: number) => Array.from({ length: n }, () => [landings(board.numbers, board.size, board.start)[0]!, UNDO]).flat();

test("Purrhop: a board left far past the old jump limit carries on, and reaching the fish still scores", async ({ page, request }) => {
  const { slot, game, board } = await serve(page, request);
  const before = wander(board, 60);
  await leaveBoard(page, slot.puzzleId, { moves: before });
  await page.goto("/play/?p=1");
  await expect(meter(game)).toContainText(`60 jumps · Purrfect in ${board.par}`, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(results(page)).toHaveCount(0);
  expect(await storedResults(page)).toEqual([]);
  await expectTargets(game, board, board.start);

  // An undone jump still counts.
  const route = shortestRoute(board).slice(1);
  await tile(game, route[0]!).tap();
  await game.getByRole("button", { name: "Undo" }).tap();
  await expect(meter(game)).toContainText("61 jumps ·");
  await expect(tile(game, board.start)).toHaveClass(/\bcat\b/);
  for (const c of route) await tile(game, c).tap();

  const moves = [...before, route[0]!, UNDO, ...route];
  const expected = resultOf({ moves }, board)!;
  expect(expected).toMatchObject({ outcome: "won", scoreLabel: `${61 + board.par} jumps (Purrfect in ${board.par})` });
  const sheet = results(page);
  await expect(sheet).toContainText("Cleared");
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "won", score: expected.score, tries: expected.tries })]);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".review .kit-verdict")).toContainText(`${61 + board.par} jumps, 61 undone`);
});

test("Purrhop: Show answer asks first in place, then ends the puzzle as Knocked off with a shortest route", async ({ page, request }) => {
  const { game, board } = await open(page, request);
  await start(page, game);
  await tile(game, landings(board.numbers, board.size, board.start)[0]!).tap();
  await expect(meter(game)).toContainText("1 jump ·");

  await giveUpTwice(page, game);
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Gave up");
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);
  await collapseResults(page);
  const review = game.locator(".review");
  await expect(review).toContainText("You made 1 jump.");
  await expect(review).toContainText(`A shortest route: ${board.par} jumps`);
  await expect(game.locator(".board .tile:enabled")).toHaveCount(0);
  await expect(game.locator(".buttons")).toBeHidden();

  // Still over after a reload, and the next puzzle is open.
  await page.reload();
  await expect(review).toContainText("A shortest route:", { timeout: 10_000 });
  await expect(showAnswer(game)).toBeHidden();
  await page.goto("/play/?p=2");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toBeVisible();
});

test("Purrhop: a loss saved under the old jump limit stands, and its board can still be finished", async ({ page, request }) => {
  const { slot, game, board, key } = await serve(page, request);
  const before = wander(board, board.cap);
  await leaveBoard(page, slot.puzzleId, { moves: before });
  await page.goto("/");
  await seedResults(page, [
    finished(TODAY, 1, GAME, { puzzleId: slot.puzzleId, outcome: "lost", tries: board.cap, maxTries: 17, score: 0, perfect: false, scoreLabel: "Out of tries" }),
  ]);
  await page.goto("/play/?p=1");
  await expect(results(page)).toContainText("Out of tries", { timeout: 10_000 });
  await collapseResults(page);
  for (const c of shortestRoute(board).slice(1)) await tile(game, c).tap();
  await expect(game.locator(".review .kit-verdict")).toContainText(`${board.cap + board.par} jumps`);
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);
  // Every jump after the loss was saved: a reload shows the finished floor.
  await expect
    .poll(() => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? "{}") as Partial<State>).moves?.length, key))
    .toBe(before.length + board.par);
  await page.reload();
  await expect(game.locator(".review .kit-verdict")).toContainText(`${board.cap + board.par} jumps`, { timeout: 10_000 });
});
