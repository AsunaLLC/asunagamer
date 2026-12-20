import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { LOOP_LETTERS, pounce, type Puzzle, regionName, resultOf, truthOf } from "../../../games/purrlap/src/logic";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:purrlap";
const MAX = 1;

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "purrlap");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, puzzle: manifest.puzzle as Puzzle };
}

const pounceButton = (game: FrameLocator) => game.getByRole("button", { name: /^Check/ });

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Purrlap" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
}

/** Tap a thing's loops to move it from region `from` (-1 = unsorted) to region `to`. */
async function sort(game: FrameLocator, p: Puzzle, item: number, from: number, to: number) {
  const label = p.items[item]!.label;
  if (to === 0) return game.getByRole("button", { name: `${label}: none of the three` }).tap();
  const start = from < 0 ? 0 : from;
  for (let r = 0; r < 3; r++) {
    if (((start ^ to) >> r) & 1) await game.getByRole("button", { name: `${label}: ${LOOP_LETTERS[r]}, ${p.rings[r]}`, exact: true }).tap();
  }
}

test("Purrlap: tap things into loops, resume, and check once (confirming) to be graded", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle } = await open(page, request);
  const truth = puzzle.items.map(truthOf);
  await start(game);
  await expect(pounceButton(game)).toBeDisabled();

  // One slip: the first thing put in a loop it isn't in. 23/24 still passes.
  const off = truth[0]! ^ 1;
  const placed = truth.map((m, i) => (i === 0 ? off : m));
  for (const [i, m] of placed.entries()) await sort(game, puzzle, i, -1, m);
  await expect(pounceButton(game)).toBeEnabled();

  // The draft is saved: a reload keeps it, with no intro.
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STATE)).toContain(`"draft":[${placed.join(",")}]`);
  await page.reload();
  await expect(pounceButton(game)).toBeEnabled({ timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // One check: the first tap arms, the second is graded.
  await pounceButton(game).tap();
  await expect(game.locator(".kit-message")).toContainText("Tap Check again");
  await pounceButton(game).tap();

  const state = pounce({ pounces: [] }, puzzle, MAX, placed);
  const expected = resultOf(state, puzzle, MAX)!;
  expect(expected).toMatchObject({ outcome: "won", scoreLabel: "23/24 placements" });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".source")).toContainText("Source:");
  // The answer carries no counts, so nothing reads as right beside the A/B/C loops;
  // each thing shows the pick against the answer.
  await expect(game.locator(".diagram-title")).toHaveText("The answer");
  await expect(game.locator(".diagram .off")).toHaveCount(0);
  await expect(game.locator(".rows")).toBeHidden();
  await expect(game.locator(".verdict.right")).toHaveCount(7);
  const wrong = game.locator(".verdict.wrong");
  await expect(wrong).toHaveCount(1);
  await expect(wrong).toContainText(puzzle.items[0]!.label);
  await expect(wrong).toContainText("1 loop wrong");
  await expect(wrong).toContainText(`Your pick: ${regionName(off)} · Answer: ${regionName(truth[0]!)}`);
  await expect(pounceButton(game)).toBeHidden();

  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(errors).toEqual([]);
});

test("Purrlap is lost at the chance line: three items wrong in every way", async ({ page, request }) => {
  const { game, puzzle } = await open(page, request);
  const truth = puzzle.items.map(truthOf);
  await start(game);
  // 15 of 24 placements is what random sorting gets: Knocked off.
  const placed = truth.map((m, i) => (i < 3 ? m ^ 7 : m));
  for (const [i, m] of placed.entries()) await sort(game, puzzle, i, -1, m);
  await pounceButton(game).tap();
  await pounceButton(game).tap();
  const expected = resultOf(pounce({ pounces: [] }, puzzle, MAX, placed), puzzle, MAX)!;
  expect(expected).toMatchObject({ outcome: "lost", score: 0, scoreLabel: "15/24 placements" });
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".diagram-title")).toHaveText("The answer");
  await expect(game.locator(".verdict.wrong")).toHaveCount(3);
  await expect(game.locator(".verdict.right")).toHaveCount(5);
});
