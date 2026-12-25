import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import library from "../../../content/levels/snug-fit.json" with { type: "json" };
import { boardOf, type Puzzle, resultOf, type State, turned } from "../../../games/snug-fit/src/logic";
import { laidOut, type Placement, solve } from "../../../games/snug-fit/src/solver";
import { giveUpTwice, leaveBoard, showAnswer, storedResults } from "./open-ended";
import { findGame, FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";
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

/** Drag a tray piece onto the bed so its top-left box corner lands on `spot`, turning it first (tap it, then Turn). */
async function put(page: Page, game: FrameLocator, puzzle: Puzzle, p: Placement, turnsNow: number[]) {
  const slot = game.locator(`.slot[data-piece="${p.piece}"]`);
  if (turnsNow[p.piece] !== p.turn) await slot.click();
  while (turnsNow[p.piece] !== p.turn) {
    await game.getByRole("button", { name: "Turn", exact: true }).click();
    turnsNow[p.piece] = (turnsNow[p.piece]! + 1) % 4;
  }
  await dragTo(page, game, slot.locator(".piece"), puzzle, p.spot);
}

/** The bed square (row, column) under a placement's top-left square: the first square of the turned piece's top row. */
function topLeftSquare(puzzle: Puzzle, p: Placement): { r: number; c: number } {
  const shape = turned(boardOf(puzzle).pieces[p.piece]!, p.turn);
  return { r: p.spot.r, c: p.spot.c + Math.min(...shape.filter(([r]) => r === 0).map(([, c]) => c)) };
}

/** Tap the middle of a bed square. */
async function tapSquare(game: FrameLocator, puzzle: Puzzle, at: { r: number; c: number }) {
  const bed = game.locator(".board .bed");
  const cell = (await bed.boundingBox())!.width / boardOf(puzzle).cols;
  await bed.tap({ position: { x: (at.c + 0.5) * cell, y: (at.r + 0.5) * cell } });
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

test("Purrcel: a drop that doesn't fit and taking a piece off cost nothing; every put-down is a move", async ({ page, request }) => {
  const { game, puzzle } = await open(page, request);
  const board = boardOf(puzzle);
  const answer = solve(board, 1)[0]!;
  await start(game);
  const turns = board.pieces.map(() => 0);
  const placed = game.locator(".board .bed .piece.placed");

  // Off the bed's edge: refused, no move.
  const first = answer[0]!;
  await put(page, game, puzzle, { ...first, spot: { r: board.rows, c: board.cols } }, turns);
  await expect(placed).toHaveCount(0);
  await expect(game.locator(".meter")).toContainText("0 moves");

  // Put the same piece down and drag it back to the tray: a move each time.
  for (let i = 0; i < 2; i++) {
    await put(page, game, puzzle, first, turns);
    await expect(placed).toHaveCount(1);
    const box = (await placed.boundingBox())!;
    const tray = (await game.locator(".tray").boundingBox())!;
    const cell = (await game.locator(".board .bed").boundingBox())!.width / board.cols;
    const [r, c] = (await placed.locator(".pc").first().evaluate((el) => [getComputedStyle(el).getPropertyValue("--r"), getComputedStyle(el).getPropertyValue("--c")])).map(Number);
    await page.mouse.move(box.x + (c! + 0.5) * cell, box.y + (r! + 0.5) * cell);
    await page.mouse.down();
    await page.mouse.move(box.x + 20, box.y + 20, { steps: 3 });
    await page.mouse.move(tray.x + tray.width / 2, tray.y + tray.height - 10, { steps: 8 });
    await page.mouse.up();
    await expect(placed).toHaveCount(0);
  }
  await expect(game.locator(".meter")).toContainText(`2 moves · Purrfect in ${board.par}`);

  for (const p of answer) await put(page, game, puzzle, p, turns);
  const sheet = results(page);
  await expect(sheet).toContainText(`${2 + board.par} moves (Purrfect in ${board.par})`, { timeout: 10_000 });
  await expect(sheet).toContainText("Great");
});

/** Today's puzzle 1 is Purrcel, with a board on the device as the player left it. Needs a scheduled day. */
async function openLeft(page: Page, request: Parameters<typeof serveAsToday>[1], left: (puzzle: Puzzle) => State): Promise<{ game: FrameLocator; puzzle: Puzzle }> {
  test.skip(!(await findGame(request, "snug-fit")), "Purrcel has no published day");
  await page.clock.setFixedTime(FROZEN_NOW);
  const slot = await serveAsToday(page, request, "snug-fit");
  const puzzle = slot.puzzle as Puzzle;
  await leaveBoard(page, slot.puzzleId, left(puzzle));
  await page.goto("/play/?p=1");
  return { game: page.frameLocator('iframe[title="Daily puzzle"]'), puzzle };
}

test("Purrcel: a board left far past the old move limit carries on, and filling the bed still scores", async ({ page, request }) => {
  // One piece short of a full bed, after ten times the fewest moves.
  const short = (puzzle: Puzzle): State => {
    const board = boardOf(puzzle);
    const answer = solve(board, 1)[0]!;
    const last = answer.at(-1)!;
    const s = laidOut(board, answer);
    s.spots[last.piece] = null;
    return { ...s, log: [...Array<number>(10 * board.par).fill(last.piece), ...answer.slice(0, -1).map((p) => p.piece)] };
  };
  const { game, puzzle } = await openLeft(page, request, short);
  const board = boardOf(puzzle);
  const last = solve(board, 1)[0]!.at(-1)!;
  const before = short(puzzle);
  await expect(game.locator(".meter")).toContainText(`${before.log.length} moves · Purrfect in ${board.par}`, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(results(page)).toHaveCount(0);
  expect(await storedResults(page)).toEqual([]);

  await put(page, game, puzzle, last, [...before.turns]);
  const expected = resultOf(board, { ...laidOut(board, solve(board, 1)[0]!), log: [...before.log, last.piece] })!;
  expect(expected.outcome).toBe("won");
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!, { timeout: 10_000 });
  await expect(sheet).toContainText("Cleared");
  await expect(sheet).not.toContainText("Knocked off");
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "won", score: expected.score, tries: expected.tries })]);
  expect(await sharedBody(page)).toBe(expected.shareBody);
});

test("Purrcel: Show answer asks first in place, then ends the puzzle as Knocked off with the answer on the bed", async ({ page, request }) => {
  const one = (puzzle: Puzzle): State => {
    const board = boardOf(puzzle);
    const first = solve(board, 1)[0]!.slice(0, 1);
    return { ...laidOut(board, first), log: first.map((p) => p.piece) };
  };
  const { game, puzzle } = await openLeft(page, request, one);
  const board = boardOf(puzzle);
  const placed = game.locator(".board .bed .piece.placed");
  await expect(placed).toHaveCount(1, { timeout: 10_000 });

  await giveUpTwice(page, game);
  await expect(game.getByRole("status")).toContainText("The answer is on the bed");
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off", { timeout: 10_000 });
  await expect(sheet).toContainText("Gave up");
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);
  await collapseResults(page);

  // Still over after a reload, with the whole answer on the bed.
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await expect(game.locator(".meter")).toHaveText(`The answer · Purrfect in ${board.par}`, { timeout: 10_000 });
    await expect(placed).toHaveCount(board.pieces.length);
    await expect(game.locator(".tray")).toBeHidden();
    await expect(showAnswer(game)).toBeHidden();
  }
});

test("Purrcel: tap a piece, Turn it and tap the bed (no dragging); a picked-up piece goes back to the tray for free", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle } = await open(page, request);
  const board = boardOf(puzzle);
  const answer = solve(board, 1)[0]!;
  await start(game);
  const turn = game.getByRole("button", { name: "Turn", exact: true });
  const placed = game.locator(".board .bed .piece.placed");
  await expect(turn).toBeHidden();
  const buttonsBefore = (await game.locator(".buttons").boundingBox())!;

  // The first piece by the screen-reader path: a click on the slot picks it up, Turn, then a click on a named bed square.
  const first = answer[0]!;
  const slot = game.locator(`.slot[data-piece="${first.piece}"]`);
  await slot.click();
  await expect(slot).toHaveAttribute("aria-pressed", "true");
  await expect(turn).toBeVisible();
  // Turn keeps its reserved place: the button row didn't move or grow.
  expect(await game.locator(".buttons").boundingBox()).toEqual(buttonsBefore);
  for (let t = 0; t < first.turn; t++) await turn.click();
  const at = topLeftSquare(puzzle, first);
  await game.getByRole("button", { name: `Row ${at.r + 1}, column ${at.c + 1}`, exact: true }).click();
  await expect(placed).toHaveCount(1);
  await expect(game.locator(".meter")).toContainText(`1 move · Purrfect in ${board.par}`);
  await expect(turn).toBeHidden();

  // Tap the piece on the bed, then the tray: it goes back without spending a move.
  await tapSquare(game, puzzle, at);
  await expect(game.locator(".kit-message")).toContainText("the tray to take it off");
  // Its own empty slot in the tray takes it off (a double-tap away for a screen reader).
  await game.locator(`.slot[data-piece="${first.piece}"]`).tap();
  await expect(placed).toHaveCount(0);
  await expect(game.locator(".meter")).toContainText(`1 move · Purrfect in ${board.par}`);

  // A tap where it doesn't fit costs nothing and keeps the piece picked up.
  let used = 1;
  await game.locator(`.slot[data-piece="${first.piece}"]`).tap();
  await tapSquare(game, puzzle, { r: board.rows - 1, c: board.cols - 1 });
  if ((await placed.count()) === 0) {
    await expect(game.locator(".meter")).toContainText("1 move");
    await expect(game.locator(`.slot[data-piece="${first.piece}"]`)).toHaveAttribute("aria-pressed", "true");
  } else {
    // The corner happened to fit (a move): take it back off for free and pick the piece up again.
    used++;
    await tapSquare(game, puzzle, { r: board.rows - 1, c: board.cols - 1 });
    await game.locator(`.slot[data-piece="${first.piece}"]`).tap();
    await expect(placed).toHaveCount(0);
    await game.locator(`.slot[data-piece="${first.piece}"]`).tap();
  }

  // Every piece by taps: the first is already turned and picked up.
  for (const [i, p] of answer.entries()) {
    if (i > 0) {
      await game.locator(`.slot[data-piece="${p.piece}"]`).tap();
      for (let t = 0; t < p.turn; t++) await turn.tap();
    }
    await tapSquare(game, puzzle, topLeftSquare(puzzle, p));
    await expect(placed).toHaveCount(i + 1);
  }
  const sheet = results(page);
  await expect(sheet).toContainText(`${used + board.par} moves (Purrfect in ${board.par})`, { timeout: 10_000 });
  expect(errors).toEqual([]);
});
