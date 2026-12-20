import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import library from "../../../content/levels/snug-fit.json" with { type: "json" };
import { boardOf, type Puzzle } from "../../../games/snug-fit/src/logic";
import { type Placement, solve } from "../../../games/snug-fit/src/solver";
import { findGame, FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { spinOnly } from "./spin";

test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

/**
 * Open Purrcel: today's puzzle once a day schedules it (found through the
 * catalog, never a hard-coded day), else its first level through the random spin.
 */
async function open(page: Page, request: Parameters<typeof serveAsToday>[1]): Promise<{ game: FrameLocator; puzzle: Puzzle; daily: boolean }> {
  await page.clock.setFixedTime(FROZEN_NOW);
  if (await findGame(request, "snug-fit")) {
    const manifest = await serveAsToday(page, request, "snug-fit");
    await page.goto("/play/?p=1");
    return { game: page.frameLocator('iframe[title="Daily puzzle"]'), puzzle: manifest.puzzle as Puzzle, daily: true };
  }
  await spinOnly(page, request, "snug-fit");
  await page.goto("/spin/?game=snug-fit&level=l1");
  return { game: page.frameLocator('iframe[title="Random game"]'), puzzle: library.levels[0]!.puzzle as Puzzle, daily: false };
}

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Purrcel" })).toBeVisible({ timeout: 10_000 });
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).click();
  await expect(game.locator(".board .bed")).toBeVisible();
}

/** Drag a tray piece onto the bed so its top-left box corner lands on `spot`, turning it first. */
async function put(page: Page, game: FrameLocator, puzzle: Puzzle, p: Placement, turnsNow: number[]) {
  const slot = game.locator(`.slot[data-piece="${p.piece}"]`);
  while (turnsNow[p.piece] !== p.turn) {
    await slot.click();
    turnsNow[p.piece] = (turnsNow[p.piece]! + 1) % 4;
  }
  await dragTo(page, game, slot.locator(".piece"), puzzle, p.spot);
}

async function dragTo(page: Page, game: FrameLocator, from: ReturnType<FrameLocator["locator"]>, puzzle: Puzzle, spot: { r: number; c: number }) {
  const board = boardOf(puzzle);
  const piece = (await from.boundingBox())!;
  const bed = (await game.locator(".board .bed").boundingBox())!;
  const bedCell = bed.width / board.cols;
  const cols = Number(await from.evaluate((el) => getComputedStyle(el).getPropertyValue("--cols")));
  const srcCell = piece.width / cols;
  // Grab the middle of the piece box's top-left square, and let go over the middle of the spot's square.
  await page.mouse.move(piece.x + srcCell / 2, piece.y + srcCell / 2);
  await page.mouse.down();
  await page.mouse.move(piece.x + srcCell / 2 + 10, piece.y + srcCell / 2 + 10, { steps: 3 });
  await page.mouse.move(bed.x + (spot.c + 0.5) * bedCell, bed.y + (spot.r + 0.5) * bedCell, { steps: 8 });
  await page.mouse.up();
}

test("Purrcel: turn and drag every piece in at par for a Purrfect; reload resumes, then shows the bed", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle, daily } = await open(page, request);
  const board = boardOf(puzzle);
  const answer = solve(board, 1)[0]!;
  await start(game);
  await expect(game.locator(".meter")).toContainText(`0 moves · Purrfect in ${board.par}`);
  await expect(game.locator(".meter")).not.toContainText("left");

  const turns = board.pieces.map(() => 0);
  await put(page, game, puzzle, answer[0]!, turns);
  await expect(game.locator(".board .bed .piece.placed")).toHaveCount(1);
  await expect(game.locator(".meter")).toContainText(`1 move · Purrfect in ${board.par}`);

  // Mid-game reload: the piece stays, no intro.
  await page.waitForTimeout(300);
  await page.reload();
  await expect(game.locator(".board .bed .piece.placed")).toHaveCount(1, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  for (const p of answer.slice(1)) await put(page, game, puzzle, p, turns);
  const sheet = results(page);
  await expect(sheet).toContainText(`${board.par} moves (Purrfect in ${board.par})`, { timeout: 10_000 });
  await expect(sheet).toContainText("Purrfect");
  await collapseResults(page);
  await expect(game.locator(".meter")).toContainText("Your bed");
  await expect(game.locator(".tray")).toBeHidden();

  await page.reload();
  await expect(sheet).toContainText(`${board.par} moves (Purrfect in ${board.par})`, { timeout: 10_000 });
  // A finished daily reopens on its review (a finished spin starts the level afresh).
  if (daily) await expect(game.locator(".board .bed .piece.placed")).toHaveCount(board.pieces.length);
  expect(errors).toEqual([]);
});

test("Purrcel: a drop that doesn't fit costs nothing; there is no move limit, and extra moves lower the score", async ({ page, request }) => {
  const { game, puzzle } = await open(page, request);
  const board = boardOf(puzzle);
  const answer = solve(board, 1)[0]!;
  await start(game);
  const turns = board.pieces.map(() => 0);

  // Off the bed's edge: refused, no move.
  const first = answer[0]!;
  await put(page, game, puzzle, { ...first, spot: { r: board.rows, c: board.cols } }, turns);
  await expect(game.locator(".board .bed .piece.placed")).toHaveCount(0);
  await expect(game.locator(".meter")).toContainText("0 moves");

  // Put the same piece down and drag it back to the tray, past where a move limit would be.
  const extra = board.par + 3;
  for (let i = 0; i < extra; i++) {
    await put(page, game, puzzle, first, turns);
    await expect(game.locator(".board .bed .piece.placed")).toHaveCount(1);
    const placed = game.locator(".board .bed .piece.placed");
    const box = (await placed.boundingBox())!;
    const tray = (await game.locator(".tray").boundingBox())!;
    const cell = (await game.locator(".board .bed").boundingBox())!.width / board.cols;
    const [r, c] = (await placed.locator(".pc").first().evaluate((el) => [getComputedStyle(el).getPropertyValue("--r"), getComputedStyle(el).getPropertyValue("--c")])).map(Number);
    await page.mouse.move(box.x + (c! + 0.5) * cell, box.y + (r! + 0.5) * cell);
    await page.mouse.down();
    await page.mouse.move(box.x + 20, box.y + 20, { steps: 3 });
    await page.mouse.move(tray.x + tray.width / 2, tray.y + tray.height - 10, { steps: 8 });
    await page.mouse.up();
    await expect(game.locator(".board .bed .piece.placed")).toHaveCount(0);
  }
  await expect(game.locator(".meter")).toContainText(`${extra} moves · Purrfect in ${board.par}`);
  await expect(game.locator(".tray")).toBeVisible();

  // Still playing: fill the bed. The score is the move count.
  for (const p of answer) await put(page, game, puzzle, p, turns);
  const used = extra + board.par;
  const sheet = results(page);
  await expect(sheet).toContainText(`${used} moves (Purrfect in ${board.par})`, { timeout: 10_000 });
  await expect(sheet).not.toContainText("Out of tries");
  await expect(sheet).not.toContainText("Knocked off");
});
