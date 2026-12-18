import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { apply, boardOf, lineCells, pawsFor, type Puzzle, resultOf, type State } from "../../../games/purrojection/src/logic";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:purrojection";
const MAX = 5;

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "purrojection");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, board: boardOf(manifest.puzzle as Puzzle) };
}

const cell = (game: FrameLocator, c: number) => game.locator(`[data-cell="${c}"]`);
const lamp = (game: FrameLocator, line: number) => game.locator(`[data-line="${line}"]`);
const lives = (game: FrameLocator) => game.locator(".kit-lives");
const livesLeft = (n: number) => `${n} ${n === 1 ? "life" : "lives"} left`;
const height = (game: FrameLocator, h: number) => game.getByRole("button", { name: `${h} box${h === 1 ? "" : "es"}`, exact: true });
const buildButton = (game: FrameLocator) => game.getByRole("button", { name: "Build it" });

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Purrojection" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
}

async function setFort(game: FrameLocator, fort: readonly number[], skip: ReadonlySet<number> = new Set()) {
  for (let c = 0; c < fort.length; c++) {
    if (!fort[c] || skip.has(c)) continue;
    await cell(game, c).tap();
    await height(game, fort[c]!).tap();
  }
}

test("Purrojection: light a lamp, drag and pick heights, resume, build Mewtex's fort", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, board } = await open(page, request);
  const paws = pawsFor(board, MAX);
  await start(game);

  // A lamp needs a second tap, then costs a paw and shows its row.
  await lamp(game, 0).tap();
  await expect(game.locator(".kit-message")).toContainText("Tap the lamp again");
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(paws));
  await lamp(game, 0).tap();
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(paws - 1));
  const lit = new Set(lineCells(0));

  // Drag one stack up to its height (the primary gesture), then pick the rest.
  const first = board.heights.findIndex((h, i) => h > 0 && !lit.has(i));
  const box = (await cell(game, first).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 18 * board.heights[first]!, { steps: 8 });
  await page.mouse.up();
  await expect(cell(game, first)).toHaveAccessibleName(new RegExp(`: ${board.heights[first]} box`));

  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STATE)).toContain('"peek":0');
  await page.reload();
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(paws - 1), { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(cell(game, first)).toHaveAccessibleName(new RegExp(`: ${board.heights[first]} box`));
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await setFort(game, board.heights, new Set([...lit, first]));
  await buildButton(game).tap();

  let state: State = { moves: [] };
  state = apply(state, board, MAX, { peek: 0 });
  state = apply(state, board, MAX, { build: board.heights });
  const expected = resultOf(state, board, MAX)!;
  expect(expected.outcome).toBe("won");
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(buildButton(game)).toBeHidden();

  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(errors).toEqual([]);
});

test("Purrojection is lost once wrong forts spend more than par", async ({ page, request }) => {
  const { game, board } = await open(page, request);
  const paws = pawsFor(board, MAX);
  await start(game);
  const wrong = board.candidates.filter((f) => f.some((h, i) => h !== board.heights[i])).slice(0, paws);
  let state: State = { moves: [] };
  for (const [k, fort] of wrong.entries()) {
    await setFort(game, fort);
    await buildButton(game).tap();
    state = apply(state, board, MAX, { build: fort });
    if (k < paws - 1) await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(paws - k - 1));
  }
  const expected = resultOf(state, board, MAX)!;
  expect(expected.outcome).toBe("lost");
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
});
