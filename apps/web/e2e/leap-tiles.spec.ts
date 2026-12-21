import { type APIRequestContext, type FrameLocator, type Page } from "@playwright/test";
import { catalogPath, type DailyManifest, levelManifestPath, type LevelManifest, manifestPath, type SlotManifest } from "@purrhaps/core";
import { expect, test } from "./fixtures";
import { type Board, boardOf, landings, type Puzzle, resultOf, shortestRoute, type State, UNDO } from "../../../games/leap-tiles/src/logic";
import { settled } from "./layout";
import { catalog, findGame, FROZEN_NOW, manifest, serveAsToday, TODAY } from "./queue";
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

async function open(page: Page, request: APIRequestContext) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const slot = await serveToday(page, request);
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, board: boardOf(slot.puzzle as Puzzle), key: `dg:v3:state:${slot.puzzleId}` };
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
  await expect(meter(game)).toContainText(`${board.cap} left`);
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

test("Purrhop: out of scored jumps is Knocked off, then the floor stays live to finish it, unscored", async ({ page, request }) => {
  const { game, board, key } = await open(page, request);
  await start(page, game);
  // A first jump with somewhere to go next, so the last scored jump doesn't leave the cat stuck.
  const firsts = landings(board.numbers, board.size, board.start);
  const away = firsts.find((c) => landings(board.numbers, board.size, c).length > 0) ?? firsts[0]!;
  const moves: number[] = [];
  for (let used = 0; used < board.cap; used++) {
    await tile(game, away).tap();
    moves.push(away);
    if (used + 1 < board.cap) {
      await game.getByRole("button", { name: "Undo" }).tap();
      moves.push(UNDO);
      await expect(meter(game)).toContainText(`${board.cap - used - 1} left`);
    }
  }
  const expected = resultOf({ moves }, board)!;
  expect(expected).toMatchObject({ outcome: "lost", score: 0, scoreLabel: "Out of tries", continues: true });
  // The result is in, in the bar: the sheet stays out of the way, and the floor keeps the player.
  const sheet = results(page);
  await expect(sheet).toContainText("Out of tries");
  await expect(page.locator(".results-body")).toBeHidden();
  await expect(game.locator(".kit-message")).toContainText("Out of scored jumps. Keep going");
  await expect(game.locator(".review")).toBeHidden();
  const stored = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("dg:v3:results") ?? "{}")) as { outcome: string; score: number }[]);
  await expect.poll(stored).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);

  // Back to the start, then the shortest route: the cat reaches the fish, unscored.
  await game.getByRole("button", { name: "Undo" }).tap();
  for (const c of shortestRoute(board).slice(1)) await tile(game, c).tap();
  await expect(game.locator(".review .kit-verdict")).toContainText("Out of scored jumps");
  await expect(game.locator(".review")).toContainText(`A shortest route: ${board.par} jumps`);
  // The result never changes and is never sent twice.
  expect(await stored()).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  // The finished floor was saved: a reload shows it, done.
  // The last jump's state crosses from the game frame by message: wait for it before reloading.
  await expect
    .poll(() => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? "{}") as { moves?: unknown[] }).moves?.length, key))
    .toBe(moves.length + 1 + board.par);
  await page.reload();
  await expect(game.locator(".review .kit-verdict")).toContainText("Out of scored jumps", { timeout: 10_000 });
});
