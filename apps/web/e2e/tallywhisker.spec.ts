import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { cardsOf, hits, measure, type Puzzle, resultOf, type Stack, type State } from "../../../games/tallywhisker/src/logic";
import { settled } from "./layout";
import { measureDocument } from "./mobile";
import { FROZEN_NOW } from "./queue";
import { collapseResults, results } from "./results";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const MAX = 5;
const LEVEL = "l1";
const BOARD = `dg:spin:v1:board:tallywhisker/${LEVEL}`;

async function open(page: Page) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const res = await page.request.get(`/cdn/levels/tallywhisker/${LEVEL}.json`);
  const puzzle = ((await res.json()) as { puzzle: { puzzle: Puzzle } }).puzzle.puzzle;
  await page.goto(`/spin/?game=tallywhisker&level=${LEVEL}`);
  return { game: page.frameLocator('iframe[title="Random game"]'), puzzle };
}

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Tallywhisker" })).toBeVisible({ timeout: 15_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
}

const card = (game: FrameLocator, i: number) => game.locator(`[data-place-item="c${i}"]`);
const stackZone = (game: FrameLocator) => game.locator('[data-place-target="stack"]');
const stackHead = (game: FrameLocator) => stackZone(game).locator(".zone-head");
const lives = (game: FrameLocator) => game.locator(".kit-lives");
const livesLeft = (n: number) => `${n} ${n === 1 ? "life" : "lives"} left`;
const measureButton = (game: FrameLocator) => game.getByRole("button", { name: "Measure", exact: true });

/** The primary gesture: drag a card from the tray onto the stack. */
async function drag(page: Page, game: FrameLocator, i: number) {
  await settled(page);
  await card(game, i).scrollIntoViewIfNeeded();
  const from = (await card(game, i).boundingBox())!;
  const to = (await stackHead(game).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await page.mouse.up();
}

/** The fallback: tap a card to pick it up, then tap the stack. */
async function tapOn(game: FrameLocator, i: number) {
  await card(game, i).tap();
  await stackHead(game).tap();
}

async function build(page: Page, game: FrameLocator, stack: Stack, useDrag = false) {
  if (await game.getByRole("button", { name: "Clear", exact: true }).isEnabled()) await game.getByRole("button", { name: "Clear", exact: true }).tap();
  for (const [k, i] of cardsOf(stack).entries()) {
    if (useDrag && k === 0) await drag(page, game, i);
    else await tapOn(game, i);
    await expect(stackZone(game).locator(`[data-place-item="c${i}"]`)).toBeVisible();
  }
}

/** Stacks of one card each that miss the target. */
const misses = (puzzle: Puzzle) => puzzle.cards.map((_, i): Stack => 1 << i).filter((s) => !hits(puzzle).includes(s));

test("Tallywhisker: drag cards onto the stack, measure, resume, land the target", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle } = await open(page);
  await start(game);
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX));
  await expect(game.locator(".card.secret")).toHaveCount(5);

  // Moving cards is free; only Measure costs a try.
  const miss = misses(puzzle)[0]!;
  await build(page, game, miss, true);
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX));
  await measureButton(game).tap();
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX - 1));
  await expect(game.locator(".log .measure")).toHaveCount(1);
  await expect(game.getByRole("button", { name: "Already measured" })).toBeDisabled();

  // Resume: no intro, the measure is still there, and so is the stack.
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), BOARD)).toContain(`"measures":[${miss}]`);
  await page.reload();
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX - 1), { timeout: 15_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.locator(".log .measure")).toHaveCount(1);
  expect((await measureDocument(page.frames().find((f) => f !== page.mainFrame())!)).overflow).toEqual([]);

  const win = hits(puzzle)[0]!;
  await build(page, game, win);
  await measureButton(game).tap();

  let state: State = { measures: [] };
  state = measure(measure(state, miss), win);
  const expected = resultOf(state, puzzle, MAX);
  expect(expected.outcome).toBe("won");
  expect(expected.scoreLabel).toBe("2 measures · par 2");
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  await expect(sheet).toContainText("Purrfect");
  // Spin keeps the result apart from daily results, without a share body (spin shares are score-only).
  const stored = await page.evaluate(
    (key) => (JSON.parse(localStorage.getItem("dg:spin:v1:results") ?? "{}") as Record<string, Record<string, unknown>>)[key],
    `tallywhisker/${LEVEL}`,
  );
  expect(stored).toMatchObject({
    game: "tallywhisker",
    level: LEVEL,
    outcome: expected.outcome,
    tries: expected.tries,
    maxTries: MAX,
    scoreLabel: expected.scoreLabel,
    score: expected.score,
    perfect: expected.perfect,
  });
  expect(stored).not.toHaveProperty("shareBody");

  // The review shows every size, and the controls are gone.
  await collapseResults(page);
  await expect(game.getByRole("heading", { name: "Every size" })).toBeVisible();
  await expect(game.locator(".review-card")).toHaveCount(8);
  await expect(measureButton(game)).toBeHidden();

  // Finished reload: spin reopens the result sheet with the same, first-saved result (it does not restore the board).
  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel!, { timeout: 15_000 });
  await expect(sheet).toContainText("Purrfect");
  expect(
    await page.evaluate(
      (key) => (JSON.parse(localStorage.getItem("dg:spin:v1:results") ?? "{}") as Record<string, unknown>)[key],
      `tallywhisker/${LEVEL}`,
    ),
  ).toEqual(stored);
  expect(errors).toEqual([]);
});

test("Tallywhisker is lost after five measures that miss", async ({ page }) => {
  const { game, puzzle } = await open(page);
  await start(game);
  let state: State = { measures: [] };
  for (const [k, s] of misses(puzzle).slice(0, MAX).entries()) {
    await build(page, game, s);
    await measureButton(game).tap();
    state = measure(state, s);
    if (k < MAX - 1) await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX - k - 1));
  }
  const expected = resultOf(state, puzzle, MAX);
  expect(expected.outcome).toBe("lost");
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Out of tries");
  await collapseResults(page);
  await expect(game.locator(".review-card.winner").first()).toBeVisible();
});
