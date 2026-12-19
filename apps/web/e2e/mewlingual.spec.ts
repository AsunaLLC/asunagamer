import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { type DailyManifest, levelCatalogPath, type LevelCatalog, manifestPath, type SlotManifest } from "@purrhaps/core";
import { answerOf, type Puzzle } from "../../../games/mewlingual/src/logic";
import { settled } from "./layout";
import { gameFrame, measureDocument, report } from "./mobile";
import { FROZEN_NOW, manifest, TODAY } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

// The smallest supported phone, so overflow and touch-target problems show up here first.
test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:mewlingual";

/**
 * Mewlingual joins the queue through the mewtex-daily skill. Until a day plays it, serve one of its
 * library levels as today's first puzzle, through the real host, like `serveAsToday` does for queued games.
 */
async function serveLevelAsToday(page: Page, level: string): Promise<Puzzle> {
  const cat = (await (await page.request.get(`/cdn/${levelCatalogPath()}`)).json()) as LevelCatalog;
  expect(cat.games.some((g) => g.game.id === "mewlingual")).toBe(true);
  const file = (await (await page.request.get(`/cdn/levels/mewlingual/${level}.json`)).json()) as { puzzle: SlotManifest };
  const today = await manifest(page.request, TODAY);
  const puzzles = [file.puzzle, ...today.puzzles.filter((p) => p.game.id !== "mewlingual")].slice(0, 3).map((p, i) => ({ ...p, slot: i + 1 }));
  const served: DailyManifest = { ...today, puzzles };
  await page.addInitScript(() => {
    if (window !== window.top) return;
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("purrhaps:cdn:")) sessionStorage.removeItem(key);
  });
  await page.route(`**/cdn/${manifestPath(TODAY)}`, (route) => route.fulfill({ json: served }));
  return file.puzzle.puzzle as Puzzle;
}

async function open(page: Page, level = "l1") {
  await page.clock.setFixedTime(FROZEN_NOW);
  const puzzle = await serveLevelAsToday(page, level);
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, puzzle };
}

async function start(page: Page, game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Mewlingual" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  expect(report(await measureDocument(gameFrame(page))), "intro").toEqual([]);
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  await settled(page);
}

const line = (game: FrameLocator, t: number) => game.locator(".target").nth(t);
const placed = (game: FrameLocator, t: number) => line(game, t).locator(".build [data-place-item]");
const trayTile = (game: FrameLocator, tile: string) => game.locator(`.rack [data-place-item="tray:${tile}"]`);
const checkButton = (game: FrameLocator) => game.getByRole("button", { name: /^Check/ });

/** The primary gesture: drag a tray tile to the end of a line, edge-scrolling the host page as a player would. */
async function drag(page: Page, game: FrameLocator, tile: string, t: number) {
  const from = trayTile(game, tile);
  await from.scrollIntoViewIfNeeded();
  await settled(page);
  const a = (await from.boundingBox())!;
  const target = line(game, t).locator(".end");
  const screen = page.viewportSize()!.height;
  const visibleTop = await page.locator(".topbar").evaluate((el) => el.getBoundingClientRect().bottom);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y - 12, { steps: 3 });
  for (let i = 0; i < 200; i++) {
    const box = (await target.boundingBox())!;
    const y = box.y + box.height / 2;
    if (y > visibleTop + 70 && y < screen - 70) {
      await page.mouse.move(box.x + 22, y, { steps: 6 });
      await settled(page);
      const still = (await target.boundingBox())!;
      await page.mouse.move(still.x + 22, still.y + still.height / 2, { steps: 2 });
      break;
    }
    await page.mouse.move(160, y <= visibleTop + 70 ? visibleTop + 10 : screen - 10, { steps: 2 });
    await page.waitForTimeout(40);
  }
  await page.mouse.up();
}

/** The fallback: tap a tray tile, then the end of a line. */
async function tapPlace(game: FrameLocator, tile: string, t: number) {
  await trayTile(game, tile).tap();
  await line(game, t).locator(".end").tap();
}

async function fill(game: FrameLocator, t: number, tiles: readonly string[]) {
  for (const tile of tiles) await tapPlace(game, tile, t);
}

async function clear(game: FrameLocator, t: number) {
  await line(game, t).getByRole("button", { name: `Clear line ${t + 1}` }).tap();
  await expect(placed(game, t)).toHaveCount(0);
}

test("Mewlingual: drag tiles into lines, resume, check and win Purrfect, then review", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle } = await open(page);
  await start(page, game);
  expect(report(await measureDocument(gameFrame(page))), "first screen").toEqual([]);

  // The reading aid lights a tile everywhere, and costs nothing.
  const first = answerOf(puzzle, 0)[0]!;
  const piece = game.locator(`.example button.piece[data-tile="${first}"]`).first();
  await piece.tap();
  await expect(piece).toHaveAttribute("aria-pressed", "true");
  await expect(game.locator(`.example .lit`).first()).toBeVisible();
  await expect(checkButton(game)).toBeDisabled();

  // Primary gesture: drag two tiles from the tray into line 1; they land in order.
  const a0 = answerOf(puzzle, 0);
  await drag(page, game, a0[0]!, 0);
  await expect(placed(game, 0)).toHaveCount(1);
  await drag(page, game, a0[1]!, 0);
  await expect(placed(game, 0)).toHaveText([a0[0]!, a0[1]!]);
  await expect(game.locator(".dock-status")).toContainText("3 checks left");

  // The rest by the tap fallback.
  await fill(game, 0, a0.slice(2));
  await expect(placed(game, 0)).toHaveText(a0);
  await fill(game, 1, answerOf(puzzle, 1));

  // A reload mid-game keeps the lines and skips the intro.
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k) ?? "", STATE)).toContain(answerOf(puzzle, 1).at(-1)!);
  await page.reload();
  await expect(placed(game, 1)).toHaveText(answerOf(puzzle, 1), { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await settled(page);

  // Check needs every line filled.
  await expect(checkButton(game)).toBeDisabled();
  await fill(game, 2, answerOf(puzzle, 2));
  await fill(game, 3, answerOf(puzzle, 3));
  await expect(checkButton(game)).toBeEnabled();
  await checkButton(game).tap();

  const sheet = results(page);
  await expect(sheet).toContainText("12/12 points");
  await expect(sheet).toContainText("Purrfect");
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  const body = await sharedBody(page);
  expect(body.split("\n").slice(0, 4)).toEqual(["🟪", "🟪", "🟪", "🟪"]);
  for (let t = 0; t < 4; t++) for (const tile of answerOf(puzzle, t)) expect(body).not.toContain(tile.replace("-", ""));

  // Reopening shows the review (every line, its points, the grammar notes) and keeps one result.
  await page.reload();
  await expect(sheet).toContainText("12/12 points", { timeout: 10_000 });
  await expect(game.locator(".target.solved")).toHaveCount(4);
  await expect(game.getByRole("heading", { name: "How Mewtex's language works" })).toBeVisible();
  await settled(page);
  await collapseResults(page);
  expect(report(await measureDocument(gameFrame(page))), "review").toEqual([]);
  expect(errors).toEqual([]);
});

test("Mewlingual: wrong lines use the checks, right ones lock, and the end shows every missed answer", async ({ page }) => {
  test.setTimeout(90_000);
  const { game, puzzle } = await open(page, "l2");
  await start(page, game);
  const a = (t: number) => answerOf(puzzle, t);
  const wrong = (t: number) => [...a(t)].reverse();

  // Check 1: line 1 right, the rest wrong.
  await fill(game, 0, a(0));
  for (const t of [1, 2, 3]) await fill(game, t, wrong(t));
  await checkButton(game).tap();
  await expect(line(game, 0)).toHaveClass(/solved/);
  await expect(line(game, 0).locator(".points")).toHaveText("3 points");
  await expect(line(game, 1).locator(".mark.miss")).toHaveCount(1);
  await expect(game.locator(".dock-status")).toContainText("2 checks left");

  // Nothing changed: Check refuses, for free.
  await expect(checkButton(game)).toBeDisabled();
  await expect(game.locator(".dock-status")).toContainText("change a line first");

  // Check 2: still wrong (one tile dropped back to the tray).
  await placed(game, 1).first().tap();
  await game.locator(".dock").tap({ position: { x: 8, y: 8 } });
  await expect(placed(game, 1)).toHaveCount(a(1).length - 1);
  await checkButton(game).tap();
  await expect(game.locator(".dock-status")).toContainText("1 check left");

  // The last check asks twice.
  await clear(game, 2);
  await fill(game, 2, [a(2)[0]!]);
  await checkButton(game).tap();
  await expect(checkButton(game)).toHaveText("Check: final answer");
  await checkButton(game).tap();

  const sheet = results(page);
  // One line right is a clear (random tiles never get one).
  await expect(sheet).toContainText("3/12 points");
  await expect(sheet).toContainText("Cleared");
  await settled(page);
  await collapseResults(page);
  // The review shows the answer to every missed line.
  await expect(game.locator(".target.missed")).toHaveCount(3);
  await expect(game.locator(".target.missed .answer")).toHaveCount(3);
  await expect(line(game, 1).locator(".answer .cat-line")).toContainText(a(1)[0]!);
});

test("Mewlingual: keyboard picks a tile up and places it", async ({ page }) => {
  const { game, puzzle } = await open(page);
  await start(page, game);
  const tile = answerOf(puzzle, 0)[0]!;
  await trayTile(game, tile).focus();
  await page.keyboard.press("Enter");
  await expect(trayTile(game, tile)).toHaveAttribute("aria-pressed", "true");
  await line(game, 0).locator(".end").focus();
  await page.keyboard.press("Enter");
  await expect(placed(game, 0)).toHaveText([tile]);
});
