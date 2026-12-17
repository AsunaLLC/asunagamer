import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { pounce, type Puzzle, resultOf, type State, truthOf } from "../../../games/purrlap/src/logic";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:purrlap";
const MAX = 4;

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "purrlap");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, puzzle: manifest.puzzle as Puzzle };
}

const lives = (game: FrameLocator) => game.locator(".kit-lives");
const livesLeft = (n: number) => `${n} ${n === 1 ? "life" : "lives"} left`;
const pounceButton = (game: FrameLocator) => game.getByRole("button", { name: "Check", exact: true });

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
    if (((start ^ to) >> r) & 1) await game.getByRole("button", { name: `${label}: ${p.rings[r]}`, exact: true }).tap();
  }
}

test("Purrlap: tap things into loops, read the counts, resume, and sort it on the second pounce", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle } = await open(page, request);
  const truth = puzzle.items.map(truthOf);
  await start(game);
  await expect(pounceButton(game)).toBeDisabled();

  // First try: the first thing put in a loop it isn't in.
  const off = truth[0]! ^ 1;
  const first = truth.map((m, i) => (i === 0 ? off : m));
  for (const [i, m] of first.entries()) await sort(game, puzzle, i, -1, m);
  await expect(pounceButton(game)).toBeEnabled();
  await pounceButton(game).tap();
  await expect(game.locator(".kit-message")).toContainText(`${puzzle.rings[0]}: 1 wrong side`);
  await expect(game.locator(".kit-message")).toContainText(`${puzzle.rings[1]}: all right`);
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX - 1));

  // Repeating a pounce is refused for free.
  await pounceButton(game).tap();
  await expect(game.locator(".kit-message")).toContainText("exactly this before");

  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STATE)).toContain('"pounces":[[');
  await page.reload();
  await expect(game.locator(".log .pounce")).toHaveCount(1, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await sort(game, puzzle, 0, off, truth[0]!);
  await pounceButton(game).tap();

  const state = [first, truth].reduce<State>((s, x) => pounce(s, puzzle, MAX, x), { pounces: [] });
  const expected = resultOf(state, puzzle, MAX)!;
  expect(expected).toMatchObject({ outcome: "won", scoreLabel: "Solved in 2/4" });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".source")).toContainText("Source:");
  await expect(pounceButton(game)).toBeHidden();

  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(errors).toEqual([]);
});

test("Purrlap is lost after four wrong pounces", async ({ page, request }) => {
  const { game, puzzle } = await open(page, request);
  const truth = puzzle.items.map(truthOf);
  await start(game);
  let draft = truth.map(() => -1);
  let state: State = { pounces: [] };
  for (let k = 0; k < MAX; k++) {
    const next = truth.map((m, i) => (i === k ? m ^ 4 : m));
    for (const [i, m] of next.entries()) if (draft[i] !== m) await sort(game, puzzle, i, draft[i]!, m);
    draft = next;
    await pounceButton(game).tap();
    state = pounce(state, puzzle, MAX, next);
    if (k < MAX - 1) await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX - k - 1));
  }
  const expected = resultOf(state, puzzle, MAX)!;
  expect(expected.outcome).toBe("lost");
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".row.missed")).toHaveCount(1);
});
