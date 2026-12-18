import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  type Board,
  boardOf,
  canPlace,
  CUBBIES,
  emptyLayout,
  type Layout,
  lockedLayout,
  markOf,
  type Puzzle,
  resultOf,
  rowOf,
} from "../../../games/shelf-esteem/src/logic";
import { settled } from "./layout";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:shelf-esteem";

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "shelf-esteem");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, puzzle: manifest.puzzle as Puzzle, board: boardOf(manifest.puzzle as Puzzle) };
}

const thing = (game: FrameLocator, id: string) => game.locator(`[data-place-item="${id}"]`);
const cubby = (game: FrameLocator, c: number) => game.locator(`[data-cubby="${c}"]`);
const lives = (game: FrameLocator) => game.locator(".kit-lives");
const checkButton = (game: FrameLocator) => game.getByRole("button", { name: /^Check \(/ });

/** Wait for things to finish tumbling onto the floor. */
const landed = (game: FrameLocator) =>
  game.locator("#app").evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));

/** At 320×560 nothing in the game scrolls on its own: the frame is as tall as the game, and the page scrolls. */
async function onlyPageScrolls(page: Page, game: FrameLocator) {
  await settled(page);
  const inner = await game.locator("body").evaluate(() => {
    const out: string[] = [];
    const doc = document.scrollingElement ?? document.documentElement;
    if (doc.scrollHeight > doc.clientHeight + 1) out.push(`frame document ${doc.scrollHeight}/${doc.clientHeight}`);
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const style = getComputedStyle(el);
      if (/auto|scroll/.test(style.overflowY + style.overflowX) && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) {
        out.push(el.className);
      }
    }
    return out;
  });
  expect(inner).toEqual([]);
}

/** Tap fallback: pick a thing up, then tap the cubby. */
async function tapPlace(game: FrameLocator, id: string, c: number) {
  await thing(game, id).tap();
  await expect(thing(game, id)).toHaveAttribute("aria-pressed", "true");
  await cubby(game, c).tap();
  await expect(cubby(game, c).locator(`[data-thing="${id}"]`)).toBeVisible();
}

async function startAndLook(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Shelf Esteem" })).toBeVisible({ timeout: 10_000 });
  await game.getByRole("button", { name: "Start" }).tap();
  await game.getByRole("button", { name: "Look at the shelf" }).tap();
  await game.getByRole("button", { name: "Done looking" }).tap();
  await expect(game.locator(".floor [data-place-item]")).toHaveCount(12);
}

/** A shelf with no thing in its own cubby that the UI would accept after `checks`. */
function wrongShelf(board: Board, checks: Layout[]): Layout {
  const layout = lockedLayout(checks, board);
  const decoysFirst = [...board.floor].sort((a, b) => Number(board.home.has(a)) - Number(board.home.has(b)));
  let need = board.things - layout.filter(Boolean).length;
  for (const id of decoysFirst) {
    if (!need) break;
    const options = [...Array(CUBBIES).keys()].filter((c) => layout[c] === null && canPlace(id, c, checks, board) && markOf(id, c, board) !== "right");
    const best = options.find((c) => markOf(id, c, board) === "wrong") ?? options[0];
    if (best === undefined) continue;
    layout[best] = id;
    need--;
  }
  expect(need).toBe(0);
  return layout;
}

test("Shelf Esteem: one look, drag things back, check, resume, restore the shelf and review it", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle, board } = await open(page, request);
  const real = [...board.home.keys()];

  await expect(game.getByRole("dialog", { name: "How to play Shelf Esteem" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start" }).tap();

  // Covered until the player asks for the one look.
  await expect(game.locator(".cubby.covered")).toHaveCount(CUBBIES);
  await expect(game.locator("[data-thing]")).toHaveCount(0);
  await game.getByRole("button", { name: "Look at the shelf" }).tap();
  for (const id of real) await expect(cubby(game, board.home.get(id)!).locator(`[data-thing="${id}"]`)).toBeVisible();
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STATE)).toContain('"looked":true');
  await game.getByRole("button", { name: "Done looking" }).tap();
  await expect(game.locator(".floor [data-place-item]")).toHaveCount(board.floor.length);
  await expect(checkButton(game)).toBeDisabled();

  // The first check: six right, one a cubby off on its own shelf, and a colour twin in a real thing's cubby.
  const offByOne = real.find((id) => puzzle.shelf[rowOf(board.home.get(id)!)]!.includes(null))!;
  const homeRow = rowOf(board.home.get(offByOne)!);
  const emptyInRow = [...Array(CUBBIES).keys()].find((c) => rowOf(c) === homeRow && board.shelf[c] === null)!;
  const twinned = real.find((id) => id !== offByOne && puzzle.decoys.some((d) => d.split("-")[0] === id.split("-")[0]))!;
  const twin = puzzle.decoys.find((d) => d.split("-")[0] === twinned.split("-")[0])!;
  const rest = real.filter((id) => id !== offByOne && id !== twinned);

  // Primary gesture: drag the first thing up into its cubby.
  const first = rest[0]!;
  await landed(game);
  await settled(page);
  const from = (await thing(game, first).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  const to = async () => (await cubby(game, board.home.get(first)!).boundingBox())!;
  let box = await to();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
  await page.waitForTimeout(250); // let any edge scrolling settle before letting go
  box = await to();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 2 });
  await page.mouse.up();
  await expect(cubby(game, board.home.get(first)!).locator(`[data-thing="${first}"]`)).toBeVisible();
  await expect(lives(game)).toHaveAttribute("aria-label", "4 lives left"); // placing is free

  for (const id of rest.slice(1)) await tapPlace(game, id, board.home.get(id)!);
  await tapPlace(game, offByOne, emptyInRow);
  await tapPlace(game, twin, board.home.get(twinned)!);
  await expect(checkButton(game)).toHaveAccessibleName("Check (8 of 8 on the shelf)");
  await checkButton(game).tap();
  await expect(game.locator(".kit-message")).toHaveText("6 right, 1 right shelf but wrong spot, 1 wrong.");
  await expect(lives(game)).toHaveAttribute("aria-label", "3 lives left");
  await expect(game.locator(".lives-text")).toHaveText("3 checks left");
  await onlyPageScrolls(page, game);
  await expect(game.locator("#app")).toHaveAttribute("data-phase", "arrange", { timeout: 5000 });

  // The cat knocks the wrong ones off; right ones lock in place.
  await expect(game.locator(".cubby.mark-right")).toHaveCount(6);
  await expect(game.locator(".floor [data-place-item]")).toHaveCount(board.floor.length - 6);

  // Refusals cost nothing: a tried cubby, and a locked one.
  await thing(game, offByOne).tap();
  await cubby(game, emptyInRow).tap();
  await expect(game.locator(".kit-message")).toContainText("It can't go there.");
  await cubby(game, board.home.get(first)!).tap();
  await expect(game.locator(".kit-message")).toContainText("already right");
  await thing(game, offByOne).tap(); // put it down again
  await expect(lives(game)).toHaveAttribute("aria-label", "3 lives left");

  // Reload: no intro, no second look, and the locked things and the check are still there.
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STATE)).toContain('"checks":[[');
  await page.reload();
  await expect(game.locator(".cubby.mark-right")).toHaveCount(6);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.getByRole("button", { name: "Look at the shelf" })).toBeHidden();
  await expect(lives(game)).toHaveAttribute("aria-label", "3 lives left");
  await expect(game.locator(".check")).toHaveCount(1);
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await tapPlace(game, offByOne, board.home.get(offByOne)!);
  await tapPlace(game, twinned, board.home.get(twinned)!);
  await checkButton(game).tap();
  const label = "88% accuracy";
  const sheet = results(page);
  await expect(sheet).toContainText(label);
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await sharedBody(page)).toBe("🟪🟪🟪🟪🟪🟪🟧⬛\n🟪🟪🟪🟪🟪🟪🟪🟪\n🐾🐾🐾");
  await collapseResults(page);

  // The review: the real shelf, which things took a second check, and the decoys.
  await expect(game.locator(".meter")).toHaveText("The real shelf");
  // Nothing the results sheet already shows: no Mewtex line, no score, no paws.
  await expect(game.locator(".kit-message")).toBeHidden();
  await expect(game.locator(".lives")).toBeHidden();
  await expect(game.locator("#app")).not.toContainText(/accuracy|from memory|Purrfect/);
  await expect(game.locator(".note")).toHaveText(["2nd", "2nd"]);
  await expect(game.locator(".floor-title")).toHaveText("Never on the shelf");
  await expect(game.locator(".floor .thing")).toHaveCount(puzzle.decoys.length);
  await onlyPageScrolls(page, game);
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight > window.innerHeight)).toBe(true);
  await expect(checkButton(game)).toBeHidden();

  await page.reload();
  await expect(sheet).toContainText(label);
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await collapseResults(page);
  await expect(game.locator(".note")).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("Shelf Esteem is lost after four checks that never restore the shelf", async ({ page, request }) => {
  const { game, board } = await open(page, request);
  await startAndLook(game);
  const checks: Layout[] = [];
  for (let i = 0; i < 4; i++) {
    const layout = wrongShelf(board, checks);
    const locked = lockedLayout(checks, board);
    for (let c = 0; c < CUBBIES; c++) if (layout[c] && !locked[c]) await tapPlace(game, layout[c]!, c);
    await checkButton(game).tap();
    checks.push(layout);
    if (i < 3) await expect(game.locator("#app")).toHaveAttribute("data-phase", "arrange", { timeout: 5000 });
  }
  const expected = resultOf({ looked: true, checks, draft: emptyLayout() }, board, 4)!;
  expect(expected.outcome).toBe("lost");
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".meter")).toContainText("The real shelf");
  await expect(game.locator(".note")).toHaveText(Array(board.things).fill("missed"));
  await expect(game.locator(".check")).toHaveCount(4);
});

test("Shelf Esteem never shows the shelf twice, and places by keyboard", async ({ page, request }) => {
  const { game, board } = await open(page, request);
  await expect(game.getByRole("dialog", { name: "How to play Shelf Esteem" })).toBeVisible({ timeout: 10_000 });
  await game.getByRole("button", { name: "Start" }).tap();
  await game.getByRole("button", { name: "Look at the shelf" }).tap();
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STATE)).toContain('"looked":true');

  // Reloading mid-look skips straight to the floor.
  await page.reload();
  await expect(game.locator(".floor [data-place-item]")).toHaveCount(board.floor.length, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.getByRole("button", { name: /Look at the shelf|Done looking/ })).toHaveCount(0);
  await expect(game.locator(".bookcase [data-thing]")).toHaveCount(0);

  const id = board.floor[0]!;
  await thing(game, id).focus();
  await thing(game, id).press("Enter");
  await expect(thing(game, id)).toHaveAttribute("aria-pressed", "true");
  await cubby(game, 0).locator(".slot").focus();
  await cubby(game, 0).locator(".slot").press("Enter");
  await expect(cubby(game, 0).locator(`[data-thing="${id}"]`)).toBeVisible();
  await expect(checkButton(game)).toHaveAccessibleName("Check (1 of 8 on the shelf)");
});
