import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { boardOf, FAR, type Move, NEAR, type Puzzle, solve, xOf, yOf } from "../../../games/ripplehop/src/logic";
import { settled } from "./layout";
import { FROZEN_NOW } from "./queue";
import { collapseResults, results } from "./results";
import { sharedText } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const levels = JSON.parse(readFileSync(new URL("../../../content/levels/ripplehop.json", import.meta.url), "utf8")) as {
  levels: { id: string; puzzle: unknown }[];
};
const level = levels.levels[0]!;
const puzzle = level.puzzle as Puzzle;
const board = boardOf(puzzle);
const route = solve(board)!;

async function open(page: Page) {
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.goto(`/spin/?game=ripplehop&level=${level.id}`);
  return page.frameLocator('iframe[title="Random game"]');
}

async function start(page: Page, game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Ripplehop" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  await settled(page);
}

const beat = (game: FrameLocator) => game.locator(".stat").first();
const runs = (game: FrameLocator) => game.locator(".run");

/** Tap a position on the pond (a cell, or a bank above the cat's column), the primary gesture. */
async function tapAt(page: Page, game: FrameLocator, pos: number, column: number) {
  const svg = game.locator(".pond svg").first();
  await svg.scrollIntoViewIfNeeded();
  const box = (await svg.boundingBox())!;
  const w = board.w * 10;
  const h = board.h * 10 + 16;
  const ux = pos >= 0 ? xOf(board, pos) * 10 + 5 : column * 10 + 5;
  const uy = pos === FAR ? 4 : pos === NEAR ? h - 4 : 8 + yOf(board, pos) * 10 + 5;
  await page.touchscreen.tap(box.x + (ux / w) * box.width, box.y + (uy / h) * box.height);
}

/** Where the cat stands after each move of `moves`. */
function walk(moves: readonly Move[]): number[] {
  const out: number[] = [];
  let pos = NEAR;
  let col = board.start;
  for (const m of moves) {
    if (m !== "W") {
      if (pos === NEAR) pos = board.start * 1 + (board.h - 1) * board.w;
      else if (m === "U") pos = yOf(board, pos) === 0 ? FAR : pos - board.w;
      else if (m === "D") pos += board.w;
      else if (m === "L") pos -= 1;
      else pos += 1;
    }
    if (pos >= 0) col = xOf(board, pos);
    out.push(pos === FAR ? -100 - col : pos);
  }
  return out;
}

/** Lose the current run by waiting until it ends. */
async function loseRun(game: FrameLocator, before: number) {
  const wait = game.getByRole("button", { name: "Wait a beat" });
  for (let i = 0; i < board.budget && (await runs(game).count()) === before; i++) await wait.tap();
  await expect(runs(game)).toHaveCount(before + 1);
}

test("Ripplehop: a lost run, a refused hop, resume mid-run, then par by tapping pads", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const game = await open(page);
  await start(page, game);
  await expect(beat(game)).toHaveText(`Beat 0 of ${board.budget}`);
  await expect(game.locator(".tries-left")).toHaveText("3 tries left");

  // Run 1: waiting on the bank too long ends the run.
  await loseRun(game, 0);
  await expect(runs(game).first()).toContainText("Too slow");
  await expect(game.locator(".tries-left")).toHaveText("2 tries left");
  await expect(beat(game)).toHaveText(`Beat 0 of ${board.budget}`);

  // A tap two pads away is refused and costs no beat.
  await tapAt(page, game, (board.h - 3) * board.w + board.start, board.start);
  await expect(game.locator(".kit-message")).toHaveText("Hop to a pad right next to the cat.");
  await expect(beat(game)).toHaveText(`Beat 0 of ${board.budget}`);

  // Run 2: the par route, tapping pads (tap the cat to wait); reload halfway.
  const stops = walk(route);
  const half = Math.floor(route.length / 2);
  let column = board.start;
  for (const [i, m] of route.entries()) {
    if (i === half) {
      await expect(beat(game)).toHaveText(`Beat ${half} of ${board.budget}`);
      await page.waitForTimeout(300);
      await page.reload();
      await expect(game.locator(".pond")).toBeVisible({ timeout: 10_000 });
      await expect(game.getByRole("dialog", { name: "How to play Ripplehop" })).toHaveCount(0);
      await expect(beat(game)).toHaveText(`Beat ${half} of ${board.budget}`);
      await expect(game.locator(".tries-left")).toHaveText("2 tries left");
      await settled(page);
    }
    const pos = i === 0 ? NEAR : stops[i - 1]!;
    const to = stops[i]!;
    if (m === "W") await tapAt(page, game, pos, column);
    else await tapAt(page, game, to <= -100 ? FAR : to, column);
    if (to >= 0) column = xOf(board, to);
    if (i < route.length - 1) await expect(beat(game)).toHaveText(`Beat ${i + 1} of ${board.budget}`);
  }

  const sheet = results(page);
  await expect(sheet).toContainText(`${route.length} beats · par ${board.par}`);
  await expect(sheet.locator(".results-tier")).toHaveText("Purrfect");
  await expect(game.locator(".review")).toContainText(`Your crossing: ${route.length} beats`);
  await expect(game.locator(".review")).toContainText("Mewtex's crossing");
  expect(await sharedText(page, "Share score")).toContain(`${route.length} beats · par ${board.par}`);
  // Reopening the finished level keeps the first finish. The spin host drops a
  // level's board once it is finished (SpinStore.record), so the game reopens
  // fresh rather than on its review; only the result sheet carries over.
  await page.reload();
  await expect(sheet).toContainText(`${route.length} beats · par ${board.par}`, { timeout: 10_000 });
  await expect(sheet.locator(".results-tier")).toHaveText("Purrfect");
  expect(errors).toEqual([]);
});

test("Ripplehop: three lost runs are Knocked off, and the review shows Mewtex's route", async ({ page }) => {
  const game = await open(page);
  await start(page, game);
  await loseRun(game, 0);
  await loseRun(game, 1);
  const wait = game.getByRole("button", { name: "Wait a beat" });
  for (let i = 0; i < board.budget && (await wait.isVisible()); i++) await wait.tap();
  const sheet = results(page);
  await expect(sheet.locator(".results-tier")).toHaveText("Knocked off");
  await expect(sheet).toContainText("Out of tries");
  await collapseResults(page);
  await expect(game.locator(".review")).toContainText("Your last run");
  await expect(game.locator(".review")).toContainText(`Mewtex's crossing: ${route.length} beats (par)`);
});

test("Ripplehop: arrow keys hop and space waits", async ({ page }) => {
  const game = await open(page);
  await start(page, game);
  const pond = game.locator(".pond").first();
  await pond.focus();
  const keys: Record<Move, string> = { U: "ArrowUp", D: "ArrowDown", L: "ArrowLeft", R: "ArrowRight", W: " " };
  for (const m of route.slice(0, 4)) await pond.press(keys[m]);
  await expect(beat(game)).toHaveText(`Beat 4 of ${board.budget}`);
});
