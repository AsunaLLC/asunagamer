import { readFileSync } from "node:fs";
import { type FrameLocator, type Page } from "@playwright/test";
import { boardOf, type Puzzle, seenFrom } from "../../../games/nap-spotter/src/logic";
import { expect, test } from "./fixtures";
import { settled } from "./layout";
import { FROZEN_NOW } from "./queue";
import { collapseResults, results } from "./results";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const levels = JSON.parse(readFileSync(new globalThis.URL("../../../content/levels/nap-spotter.json", import.meta.url), "utf8")) as {
  levels: { id: string; puzzle: unknown }[];
};
const level = levels.levels[0]!;
const board = boardOf(level.puzzle as Puzzle);
const URL = `/spin/?game=nap-spotter&level=${level.id}`;

async function open(page: Page) {
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.goto(URL);
  return page.frameLocator('iframe[title="Random game"]');
}

const tile = (game: FrameLocator, c: number) => game.locator(`[data-cell="${c}"]`);

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Nap Spotter" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
}

/** Tap a tray item, then a tile (the fallback to dragging). */
async function put(game: FrameLocator, item: string, c: number) {
  await game.getByRole("button", { name: item, exact: true }).tap();
  await tile(game, c).tap();
}

test("Nap Spotter: drag the lookout, look, resume, mark a cushion, find both cats", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const game = await open(page);
  await start(game);
  const tries = board.par + 1;
  await expect(game.locator(".left")).toHaveText(`${tries - 1} looks left, then 1 check`);

  // Look needs the lookout in the room; refusals cost nothing.
  await expect(game.getByRole("button", { name: "Look", exact: true })).toBeDisabled();

  // Drag the lookout onto a tile that sees one cat (the primary gesture).
  const at = board.floor.find((t) => seenFrom(board, t) === 1 && !board.cats.includes(t))!;
  // At 320x560 the tray starts below the fold; the raw mouse doesn't scroll, so bring it into view first.
  const lookout = game.getByRole("button", { name: "Lookout", exact: true });
  await lookout.scrollIntoViewIfNeeded();
  await settled(page);
  const from = (await lookout.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  const to = async () => (await tile(game, at).boundingBox())!;
  let box = await to();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
  await page.waitForTimeout(250); // let any edge scrolling settle before letting go
  box = await to();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 2 });
  await page.mouse.up();
  await expect(tile(game, at)).toHaveAttribute("aria-label", /the lookout is here/);

  await game.getByRole("button", { name: "Look", exact: true }).tap();
  await expect(game.locator(".kit-message")).toContainText("The lookout sees 1 cat");
  await expect(tile(game, at).locator(".badge")).toHaveText("1");
  await expect(game.locator(".left")).toHaveText(`${tries - 2} looks left, then 1 check`);
  await expect(game.locator(".kit-lives")).toHaveAttribute("aria-label", `${tries - 1} lives left`);
  const shaded = board.floor.filter((t) => board.sight[at]![t]).length;
  await expect(game.locator(".tile.shade")).toHaveCount(shaded);

  // Looking again from the same tile is refused for free.
  await game.getByRole("button", { name: "Look", exact: true }).tap();
  await expect(game.locator(".kit-message")).toContainText("already looked from there");
  await expect(game.locator(".left")).toHaveText(`${tries - 2} looks left, then 1 check`);

  // Tap a cushion with nothing held to mark it, and again to clear it.
  // Not the lookout's tile: tapping that picks the lookout up instead.
  const spare = board.cushions.find((c) => !board.cats.includes(c) && c !== at)!;
  await tile(game, spare).tap();
  await expect(tile(game, spare)).toHaveAttribute("aria-label", /marked no cat/);

  // Mid-game reload: no intro, the look, the lookout and the mark are still there.
  await page.waitForTimeout(300);
  await page.reload();
  await expect(game.locator(".room")).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("dialog", { name: "How to play Nap Spotter" })).toHaveCount(0);
  await expect(tile(game, at).locator(".badge")).toHaveText("1");
  await expect(tile(game, at)).toHaveAttribute("aria-label", /the lookout is here/);
  await expect(tile(game, spare)).toHaveAttribute("aria-label", /marked no cat/);
  await tile(game, spare).tap();
  await expect(tile(game, spare)).not.toHaveAttribute("aria-label", /marked no cat/);

  // A cat only goes on a cushion; tap-to-place both and check.
  await expect(game.getByRole("button", { name: "Check", exact: true })).toBeDisabled();
  await put(game, "Cat 1", board.cats[0]!);
  await put(game, "Cat 2", board.cats[1]!);
  await game.getByRole("button", { name: "Check", exact: true }).tap();

  const sheet = results(page);
  await expect(sheet).toContainText(`2 tries · par ${board.par}`, { timeout: 10_000 });
  await expect(sheet).toContainText("Purrfect");

  // The review shows where the cats were, and the looks.
  await collapseResults(page);
  for (const c of board.cats) await expect(tile(game, c)).toHaveClass(/found/);
  await expect(game.locator(".move.check")).toContainText("both cats found");
  await expect(game.getByRole("button", { name: "Look", exact: true })).toBeHidden();
  expect(errors).toEqual([]);
});

test("Nap Spotter: a wrong check loses at once and shows the real cats", async ({ page }) => {
  const game = await open(page);
  await start(game);
  const wrong = board.cushions.filter((c) => !board.cats.includes(c)).slice(0, 2);
  // A lookout can't stand on furniture, and a cat can't nap off a cushion.
  await game.getByRole("button", { name: "Cat 1", exact: true }).tap();
  const plain = board.floor.find((t) => !board.cushions.includes(t))!;
  await tile(game, plain).tap();
  await expect(tile(game, plain)).not.toHaveAttribute("aria-label", /cat 1 is here/);
  await tile(game, wrong[0]!).tap();
  await put(game, "Cat 2", wrong[1]!);
  await game.getByRole("button", { name: "Check", exact: true }).tap();

  const sheet = results(page);
  await expect(sheet).toContainText("Out of tries", { timeout: 10_000 });
  await expect(sheet).toContainText("Knocked off");
  await collapseResults(page);
  for (const c of board.cats) await expect(tile(game, c)).toHaveClass(/missed/);
  for (const c of wrong) await expect(tile(game, c)).toHaveAttribute("aria-label", /you put a cat here: wrong/);
  await expect(game.locator(".move.check")).toContainText("wrong cushions");
});
