import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { boardOf, dash, type Dir, type Puzzle, quit, resultOf, type State } from "../../../games/slippurry/src/logic";
import { settled } from "./layout";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:slippurry";
const MAX = 3;

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "slippurry");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, board: boardOf(manifest.puzzle as Puzzle) };
}

const cushion = (game: FrameLocator, i: number) => game.locator(`[data-place-item="c${i}"]`);
const tile = (game: FrameLocator, c: number) => game.locator(`[data-cell="${c}"]`);
const lives = (game: FrameLocator) => game.locator(".kit-lives");
const livesLeft = (n: number) => `${n} ${n === 1 ? "life" : "lives"} left`;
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
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(3)); // placing is free

  // First dash by swiping the room, the next ones on the pad.
  const room = game.getByRole("group", { name: /The room/ });
  const box = (await room.boundingBox())!;
  const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dashes[0]!];
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + dx! * 60, box.y + box.height / 2 + dy! * 60, { steps: 6 });
  await page.mouse.up();
  await expect(game.locator(".meter")).toContainText(`1 of ${board.budget} dashes`);
  const half = Math.ceil(dashes.length / 2);
  for (const [k, d] of dashes.slice(1, half).entries()) {
    await dashButton(game, d).tap();
    await expect(game.locator(".meter"), `dash ${k + 2}: ${d}`).toContainText(`${k + 2} of ${board.budget} dashes`);
  }
  await expect(game.locator(".meter")).toContainText(`${half} of ${board.budget} dashes`);

  // Reload mid-run: no intro, same run.
  await expect
    .poll(() => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? "{}") as Partial<State>).runs?.[0]?.dashes.length, STATE))
    .toBe(half);
  await page.reload();
  await expect(game.locator(".meter")).toContainText(`${half} of ${board.budget} dashes`, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // The rest by keyboard.
  await room.focus();
  const KEY: Record<Dir, string> = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
  for (const d of dashes.slice(half)) await room.press(KEY[d]);

  let state: State = { runs: [], draft: [...cushions] };
  for (const d of dashes) state = dash(state, board, d);
  const expected = resultOf(state, board, MAX)!;
  expect(expected).toMatchObject({ outcome: "won", perfect: true });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".meter")).toContainText("Mewtex's route");
  await expect(game.locator(".controls")).toBeHidden();

  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel!);
  await collapseResults(page);
  await expect(game.locator(".log .run")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("Slippurry: three runs called back is Knocked off, then the room stays live to finish it, unscored", async ({ page, request }) => {
  const { game, board } = await open(page, request);
  await start(game);
  let state: State = { runs: [], draft: [] };
  for (let run = 0; run < MAX; run++) {
    const d = (["up", "down", "left", "right"] as const).find((x) => dash(state, board, x) !== state)!;
    await dashButton(game, d).tap();
    state = dash(state, board, d);
    await game.getByRole("button", { name: "Call the cat back" }).tap();
    state = quit(state, board);
    if (run < MAX - 1) await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX - run - 1));
  }
  const expected = resultOf(state, board, MAX)!;
  expect(expected).toMatchObject({ outcome: "lost", score: 0, scoreLabel: "Out of tries", continues: true });
  // The result is in, in the bar: the sheet stays out of the way, and the room keeps the player.
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText(expected.scoreLabel!);
  await expect(page.locator(".results-body")).toBeHidden();
  await expect(game.locator(".kit-message")).toContainText("Out of scored runs. Keep going");
  await expect(lives(game)).toBeHidden();
  const stored = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("dg:v3:results") ?? "{}")) as { outcome: string; score: number }[]);
  await expect.poll(stored).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);

  // A peek at Mewtex's route, then back to the room.
  await game.getByRole("button", { name: "Show Mewtex's route" }).tap();
  await expect(game.locator(".meter")).toContainText("Mewtex's route");
  await expect(game.locator(".controls")).toBeHidden();
  await game.getByRole("button", { name: "Keep playing" }).tap();
  await expect(game.locator(".controls")).toBeVisible();

  // A fourth run, unscored, with Mewtex's cushions and dashes: every bowl.
  const { cushions, dashes } = board.solution;
  for (let i = 0; i < cushions.length; i++) {
    await cushion(game, i).tap();
    await tile(game, cushions[i]!).tap();
    await expect(tile(game, cushions[i]!).locator(".cushion")).toBeVisible();
  }
  for (const [k, d] of dashes.entries()) {
    await dashButton(game, d).tap();
    if (k < dashes.length - 1) await expect(game.locator(".meter"), `dash ${k + 1}: ${d}`).toContainText(`${k + 1} of ${board.budget} dashes`);
  }
  await expect(game.locator(".meter")).toContainText(`Mewtex's route · Purrfect in ${board.par} dashes`);
  await expect(game.locator(".controls")).toBeHidden();
  await expect(game.locator(".log .run")).toHaveCount(MAX + 1);
  await expect(game.locator(".log .run").first()).toContainText("every bowl! · not scored");
  // The result never changes and is never sent twice.
  expect(await stored()).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  // The finished room was saved: a reload shows it, done. A run is saved from its first dash,
  // so wait for the last run's every dash, not just the run count.
  await expect
    .poll(() => page.evaluate((k) => {
      const runs = (JSON.parse(localStorage.getItem(k) ?? "{}") as Partial<State>).runs ?? [];
      return [runs.length, runs.at(-1)?.dashes.length];
    }, STATE))
    .toEqual([MAX + 1, dashes.length]);
  await page.reload();
  await expect(game.locator(".meter")).toContainText("Mewtex's route", { timeout: 10_000 });
  await expect(game.locator(".log .run")).toHaveCount(MAX + 1);
});
