import { type APIRequestContext, type FrameLocator, type Page } from "@playwright/test";
import { catalogPath, type DailyManifest, type LevelManifest, levelManifestPath, manifestPath, type SlotManifest } from "@purrhaps/core";
import { boardOf, type Board, noise, type Puzzle, resultOf, type State } from "../../../games/quiet-paws/src/logic";
import { rng, routeWithin } from "../../../games/quiet-paws/src/sim";
import { expect, test } from "./fixtures";
import { settled } from "./layout";
import { catalog, findGame, FROZEN_NOW, manifest, reloadAfterSave, serveAsToday, TODAY } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

// The smallest supported phone, so overflow and touch-target problems show up here first.
test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const MAX = 3;

/**
 * Serve Purrquet as puzzle 1 of today. Once Mewtex has scheduled it, that is
 * its published daily (serveAsToday); until then, its first spin level stands
 * in, served through the same daily flow.
 */
async function serve(page: Page, request: APIRequestContext): Promise<SlotManifest> {
  if (await findGame(request, "quiet-paws")) return serveAsToday(page, request, "quiet-paws");
  const level = (await (await request.get(`/cdn/${levelManifestPath("quiet-paws", "l1")}`)).json()) as LevelManifest;
  const target: SlotManifest = { ...level.puzzle, slot: 1, puzzleId: "quiet-paws" };
  const today = await manifest(request, TODAY);
  const puzzles = [target, ...today.puzzles.filter((p) => p.game.id !== "quiet-paws")].slice(0, 3).map((p, i) => ({ ...p, slot: i + 1 }));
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
  const slot = await serve(page, request);
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, board: boardOf(slot.puzzle as Puzzle), puzzleId: slot.puzzleId };
}

async function start(page: Page, game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Purrquet" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  await settled(page);
}

const tile = (game: FrameLocator, c: number) => game.locator(`[data-cell="${c}"]`);
const lives = (game: FrameLocator) => game.locator(".kit-lives");
const livesLeft = (n: number) => `${n} ${n === 1 ? "life" : "lives"} left`;
const meter = (game: FrameLocator) => game.locator(".meter");

/** The primary gesture: press on the cat and drag through every board of the route. */
async function drawByDrag(page: Page, game: FrameLocator, route: readonly number[]) {
  const centre = async (c: number) => {
    const b = (await tile(game, c).boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const first = await centre(route[0]!);
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const c of route.slice(1)) {
    const p = await centre(c);
    await page.mouse.move(p.x, p.y, { steps: 3 });
  }
  await page.mouse.up();
}

/** Three different loud routes (at most half as quiet as the best): no credit at all. */
function loudRoutes(board: Board): number[][] {
  const out: number[][] = [];
  for (let seed = 1; out.length < MAX; seed++) {
    const r = routeWithin(board, 2 * board.par + 1, 3 * board.par, rng(seed))!;
    if (!out.some((o) => o.join() === r.join())) out.push(r);
  }
  return out;
}

test("Purrquet: drag a route, tap the next, resume mid-game, keyboard to the quietest route", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, board, puzzleId } = await open(page, request);
  await start(page, game);
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX));

  // Try 1: drag a loud route. Drawing is free; only Submit spends a try.
  const [loud] = loudRoutes(board);
  await drawByDrag(page, game, loud!);
  await expect(meter(game)).toContainText(`${noise(loud!, board)} creaks so far`);
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX));
  await game.getByRole("button", { name: "Submit", exact: true }).tap();
  await expect(game.locator(".tries .try")).toHaveCount(1);
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX - 1));
  await expect(game.locator(".kit-message")).toContainText("Mewtex knows a quieter route");
  // The same route again is refused, not spent.
  await expect(game.getByRole("button", { name: "Submit", exact: true })).toBeDisabled();

  // Clear and start the quietest route with the tap fallback, then reload mid-route.
  await game.getByRole("button", { name: "Clear", exact: true }).tap();
  const half = Math.ceil(board.best.length / 2);
  for (const c of board.best.slice(1, half)) await tile(game, c).tap();
  await expect(meter(game)).toContainText(`${noise(board.best.slice(0, half), board)} creaks so far`);
  await reloadAfterSave(page, puzzleId);
  await expect(game.locator(".tries .try")).toHaveCount(1, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX - 1));
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // The keyboard draws the whole quietest route from the cat and submits it.
  await game.getByRole("button", { name: "Clear", exact: true }).tap();
  const floor = game.getByRole("group", { name: /The floor/ });
  await floor.focus();
  for (let i = 1; i < board.best.length; i++) {
    const d = board.best[i]! - board.best[i - 1]!;
    await floor.press(d === 1 ? "ArrowRight" : d === -1 ? "ArrowLeft" : d > 0 ? "ArrowDown" : "ArrowUp");
  }
  await expect(meter(game)).toContainText(`${board.par} creaks so far`);
  await floor.press("Enter");

  const state: State = { tries: [loud!, board.best] };
  const expected = resultOf(state, board, MAX)!;
  expect(expected).toMatchObject({ outcome: "won", perfect: true, scoreLabel: `${board.par} creaks · par ${board.par}` });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(meter(game)).toContainText(`Quietest: ${board.par} creaks`);
  await expect(game.locator(".buttons")).toBeHidden();
  await expect(game.locator(".kit-verdict")).toHaveCount(2);

  // Reopening shows the review again, with the same result.
  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel!);
  await collapseResults(page);
  await expect(game.locator(".kit-verdict")).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("Purrquet is Knocked off after three loud routes, and the review shows the quietest", async ({ page, request }) => {
  const { game, board } = await open(page, request);
  await start(page, game);
  const routes = loudRoutes(board);
  for (const [i, route] of routes.entries()) {
    if (i > 0) await game.getByRole("button", { name: "Clear", exact: true }).tap();
    await drawByDrag(page, game, route);
    await game.getByRole("button", { name: "Submit", exact: true }).tap();
    if (i < MAX - 1) await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX - i - 1));
  }
  const expected = resultOf({ tries: routes }, board, MAX)!;
  expect(expected).toMatchObject({ outcome: "lost", score: 0, scoreLabel: "Out of tries" });
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".legend")).toContainText(`Quietest route, ${board.par} creaks`);
  await expect(game.locator(".kit-verdict.wrong")).toHaveCount(MAX);
});
