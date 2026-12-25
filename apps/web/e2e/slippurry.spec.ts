import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { type Board, boardOf, dash, type Dir, type Puzzle, quit, resultOf, type State } from "../../../games/slippurry/src/logic";
import { settled } from "./layout";
import { giveUpTwice, leaveBoard, showAnswer, storedResults } from "./open-ended";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:slippurry";

/** Serve Slippurry as today's puzzle 1. */
async function serve(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "slippurry");
  return { game: page.frameLocator('iframe[title="Daily puzzle"]'), board: boardOf(manifest.puzzle as Puzzle), puzzleId: manifest.puzzleId };
}

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  const served = await serve(page, request);
  await page.goto("/play/?p=1");
  return served;
}

const cushion = (game: FrameLocator, i: number) => game.locator(`[data-place-item="c${i}"]`);
const tile = (game: FrameLocator, c: number) => game.locator(`[data-cell="${c}"]`);
const meter = (game: FrameLocator) => game.locator(".meter");
/** The meter while playing: every dash so far, and the fewest. */
const tally = (n: number, board: Board) => `${n} ${n === 1 ? "dash" : "dashes"} · Purrfect in ${board.par} ·`;
const dashButton = (game: FrameLocator, d: Dir) => game.getByRole("button", { name: `Dash ${d}` });

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Slippurry" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
}

async function startAndSettle(page: Page, game: FrameLocator) {
  await start(game);
  await settled(page);
}

/** Drag a box's centre to another box's centre with the mouse (pointer events). */
async function drag(page: Page, from: { boundingBox(): Promise<{ x: number; y: number; width: number; height: number } | null> }, to: typeof from) {
  const a = (await from.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  const b = (await to.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

test("Slippurry: drag cushions down, swipe and tap the dashes, resume mid-run, win on Mewtex's route", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, board } = await open(page, request);
  const { cushions, dashes } = board.solution;
  expect(cushions).toHaveLength(board.cushions);
  await startAndSettle(page, game);

  // Dragging is the primary gesture; tapping the cushion then a tile is the fallback.
  await drag(page, cushion(game, 0), tile(game, cushions[0]!));
  await expect(tile(game, cushions[0]!).locator(".cushion")).toBeVisible();
  for (let i = 1; i < cushions.length; i++) {
    await cushion(game, i).tap();
    await tile(game, cushions[i]!).tap();
    await expect(tile(game, cushions[i]!).locator(".cushion")).toBeVisible();
  }
  await expect(meter(game)).toHaveText(`${tally(0, board)} 0 of ${board.bowls.length} bowls`); // placing is free

  // First dash by swiping the room, the next ones on the pad.
  const room = game.getByRole("group", { name: /The room/ });
  const box = (await room.boundingBox())!;
  const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dashes[0]!];
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + dx! * 60, box.y + box.height / 2 + dy! * 60, { steps: 6 });
  await page.mouse.up();
  await expect(meter(game)).toContainText(tally(1, board));
  const half = Math.ceil(dashes.length / 2);
  for (const [k, d] of dashes.slice(1, half).entries()) {
    await dashButton(game, d).tap();
    await expect(meter(game), `dash ${k + 2}: ${d}`).toContainText(tally(k + 2, board));
  }
  await expect(meter(game)).toContainText(tally(half, board));

  // Reload mid-run: no intro, same run.
  await expect
    .poll(() => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? "{}") as Partial<State>).runs?.[0]?.dashes.length, STATE))
    .toBe(half);
  await page.reload();
  await expect(meter(game)).toContainText(tally(half, board), { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // The rest by keyboard.
  await room.focus();
  const KEY: Record<Dir, string> = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
  for (const d of dashes.slice(half)) await room.press(KEY[d]);

  let state: State = { runs: [], draft: [...cushions] };
  for (const d of dashes) state = dash(state, board, d);
  const expected = resultOf(state, board)!;
  expect(expected).toMatchObject({ outcome: "won", perfect: true });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(meter(game)).toContainText("Mewtex's route");
  await expect(game.locator(".controls")).toBeHidden();

  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel!);
  await collapseResults(page);
  await expect(game.locator(".log .run")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("Slippurry: a board left after five spent runs carries on, and eating every bowl still scores", async ({ page, request }) => {
  const { game, board, puzzleId } = await serve(page, request);
  const { cushions, dashes } = board.solution;
  // Five runs as they were saved when a run ended at its dash limit: nothing marks them as over.
  const d = (["up", "down", "left", "right"] as const).find((x) => dash({ runs: [], draft: [] }, board, x).runs.length > 0)!;
  const back = ({ up: "down", down: "up", left: "right", right: "left" } as const)[d];
  const spent = { cushions: [], dashes: Array.from({ length: board.budget }, (_, i) => (i % 2 ? back : d)) };
  await leaveBoard(page, puzzleId, { runs: Array(5).fill(spent), draft: cushions });
  await page.goto("/play/?p=1");
  let total = 5 * board.budget;
  await expect(meter(game)).toContainText(tally(total, board), { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(results(page)).toHaveCount(0);
  expect(await storedResults(page)).toEqual([]);

  // The fifth run is still going: call the cat back, and the cushions are free to move again.
  await expect(game.locator(".log .run").first()).toContainText("running");
  await expect(game.locator(".basket")).toBeHidden();
  await game.getByRole("button", { name: "Call the cat back" }).tap();
  await expect(game.locator(".log .run").first()).not.toContainText("running");
  await expect(game.locator(".basket")).toBeVisible();
  await expect(meter(game)).toContainText(tally(total, board));

  let state: State = { runs: Array(5).fill({ ...spent, quit: true }), draft: [...cushions] };
  for (const [k, x] of dashes.entries()) {
    await dashButton(game, x).tap();
    state = dash(state, board, x);
    total++;
    if (k < dashes.length - 1) await expect(meter(game), `dash ${k + 1}: ${x}`).toContainText(tally(total, board));
  }
  const expected = resultOf(state, board)!;
  expect(expected).toMatchObject({ outcome: "won", perfect: false, scoreLabel: `${total} dashes (Purrfect in ${board.par})` });
  const sheet = results(page);
  await expect(sheet).toContainText("Cleared");
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "won", score: expected.score, tries: expected.tries })]);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".log .run")).toHaveCount(6);
  await expect(game.locator(".log .run").first()).toContainText("every bowl!");
});

test("Slippurry: Show answer asks first in place, then ends the puzzle as Knocked off with Mewtex's route", async ({ page, request }) => {
  const { game, board } = await open(page, request);
  await start(game);
  const d = (["up", "down", "left", "right"] as const).find((x) => dash({ runs: [], draft: [] }, board, x).runs.length > 0)!;
  await dashButton(game, d).tap();
  await expect(meter(game)).toContainText(tally(1, board));
  const expected = resultOf({ ...quit(dash({ runs: [], draft: [] }, board, d), board), gaveUp: true }, board)!;

  await giveUpTwice(page, game);
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Gave up");
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(meter(game)).toContainText(`Mewtex's route · Purrfect in ${board.par} dashes`);
  await expect(game.locator(".controls")).toBeHidden();

  // Still over after a reload, and the next puzzle is open.
  await page.reload();
  await expect(meter(game)).toContainText("Mewtex's route", { timeout: 10_000 });
  await expect(showAnswer(game)).toBeHidden();
  await page.goto("/play/?p=2");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toBeVisible();
});
