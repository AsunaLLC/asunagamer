import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { parsePuzzle, type Puzzle, truths } from "../../../games/purrcession/src/content";
import { check, movePin, newState, resultOf, type State } from "../../../games/purrcession/src/logic";
import { seededShuffle, contentSeed } from "../../../packages/play/src/shuffle";
import { settled } from "./layout";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:purrcession";
/** Set PURRCESSION_SHOTS=<dir> to save screenshots of each state for review. */
const SHOTS = process.env.PURRCESSION_SHOTS;

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "purrcession");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  const puzzle = parsePuzzle(manifest.puzzle);
  return { game, puzzle, order: seededShuffle([0, 1, 2, 3], contentSeed(manifest.puzzle)) };
}

async function start(game: FrameLocator, page: Page) {
  await expect(game.getByRole("dialog", { name: "How to play Purrcession" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await page.waitForTimeout(1200);
  await shot(page, "1-intro");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  await settled(page);
}

const savedPins = (page: Page): Promise<number[]> =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").pins ?? [], STATE);
const card = (game: FrameLocator, p: Puzzle, ev: number) => game.locator(".tray .card").filter({ hasText: p.events[ev]!.label });
const plot = (game: FrameLocator) => game.locator("[data-plot]");

/** The chart's 3px outline: the line is drawn inside it. */
const BORDER = 3;

/** Page coordinates of month `m` on the chart. */
async function chartPoint(game: FrameLocator, p: Puzzle, m: number) {
  const box = (await plot(game).boundingBox())!;
  return { x: box.x + BORDER + ((box.width - 2 * BORDER) * m) / (p.values.length - 1), y: box.y + box.height / 2 };
}

/** Drag a card from the tray onto the chart at month `m` (the primary gesture). */
async function dragCard(page: Page, game: FrameLocator, p: Puzzle, ev: number, m: number) {
  const from = (await card(game, p, ev).boundingBox())!;
  const to = await chartPoint(game, p, m);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

/** Tap a card, then tap the chart (the fallback). */
async function tapPlace(page: Page, game: FrameLocator, p: Puzzle, ev: number, m: number) {
  await card(game, p, ev).tap();
  await expect(card(game, p, ev)).toHaveAttribute("aria-pressed", "true");
  const box = (await plot(game).boundingBox())!;
  const at = await chartPoint(game, p, m);
  // Tap positions count from inside the outline.
  await plot(game).tap({ position: { x: at.x - box.x - BORDER, y: box.height / 2 } });
}

function expected(p: Puzzle, order: number[], first: number[], final: number[]) {
  let s: State = newState();
  first.forEach((m, i) => (s = movePin(s, i, m, p)));
  s = check(s)!;
  final.forEach((m, i) => (s = movePin(s, i, m, p)));
  return resultOf(check(s)!, p, order)!;
}

test("Purrcession: drag and tap events onto the chart, check, resume, fine-tune and lock in", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle, order } = await open(page, request);
  const T = truths(puzzle);
  await start(game, page);
  await expect(game.getByText(puzzle.series)).toBeVisible();
  const checkButton = game.getByRole("button", { name: "Check", exact: true });
  await expect(checkButton).toBeDisabled();
  await shot(page, "2-start");

  // A few months out on each, so the first check marks them right or close.
  const first = T.map((t, i) => t + [3, -10, 2, 40][i]!);
  await dragCard(page, game, puzzle, 0, first[0]!);
  await dragCard(page, game, puzzle, 1, first[1]!);
  await expect(card(game, puzzle, 0)).toHaveClass(/placed/);
  await tapPlace(page, game, puzzle, 2, first[2]!);
  await tapPlace(page, game, puzzle, 3, first[3]!);
  await expect(game.locator(".tray .card.placed")).toHaveCount(4);
  await shot(page, "3-placed");

  // The pins landed where they were dropped (a tap is a whole pixel: a month either way).
  await expect.poll(async () => (await savedPins(page)).every((m, i) => Math.abs(m - first[i]!) <= 1)).toBe(true);
  first.splice(0, 4, ...(await savedPins(page)));
  await checkButton.tap();
  await expect(game.locator(".tray .card .kit-mark")).toHaveCount(4);
  await expect(card(game, puzzle, 0).getByRole("img", { name: "Right" })).toBeVisible();
  await expect(card(game, puzzle, 3).getByRole("img", { name: "Off" })).toBeVisible();
  await shot(page, "4-checked");

  // A reload keeps the pins and the marks, with no intro.
  await expect.poll(() => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").checks?.length, STATE)).toBe(1);
  await page.reload();
  await expect(game.locator(".tray .card .kit-mark")).toHaveCount(4, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await settled(page);

  // Fine-tune: select a pin and nudge it month by month.
  await card(game, puzzle, 0).tap();
  const earlier = game.getByRole("button", { name: "One month earlier" });
  for (let i = 0; i < 3; i++) await earlier.tap();
  await shot(page, "5-fine-tune");
  // Move the far-off pin by dragging it along the chart.
  const fromPin = await chartPoint(game, puzzle, first[3]!);
  const toPin = await chartPoint(game, puzzle, T[3]!);
  await page.mouse.move(fromPin.x, fromPin.y);
  await page.mouse.down();
  await page.mouse.move(toPin.x, toPin.y, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await savedPins(page))[3]).toBe(T[3]);
  const final = await savedPins(page);
  expect(final).toEqual([first[0]! - 3, first[1], first[2], T[3]]);

  // The final check needs a second tap.
  const finalButton = game.getByRole("button", { name: "Final check" });
  await finalButton.tap();
  await expect(game.getByRole("button", { name: "Tap again to lock in" })).toBeVisible();
  await game.getByRole("button", { name: "Tap again to lock in" }).tap();

  const want = expected(puzzle, order, first, final);
  expect(want.outcome).toBe("won");
  const sheet = results(page);
  await expect(sheet).toContainText(want.scoreLabel);
  expect(await sharedBody(page)).toBe(want.shareBody);
  await shot(page, "6-results");
  await collapseResults(page);
  const review = game.getByRole("list", { name: "Your pins and the real dates" });
  await expect(review.locator("li")).toHaveCount(4);
  await expect(review).toContainText(puzzle.events[0]!.label);
  await expect(checkButton).toBeHidden();
  await shot(page, "7-review");

  await page.reload();
  await expect(sheet).toContainText(want.scoreLabel);
  expect(errors).toEqual([]);
});

test("Purrcession is Knocked off when every pin is years away", async ({ page, request }) => {
  const { game, puzzle, order } = await open(page, request);
  const T = truths(puzzle);
  await start(game, page);
  const far = T.map((t) => (t > puzzle.values.length / 2 ? t - 120 : t + 120));
  for (let i = 0; i < 4; i++) await tapPlace(page, game, puzzle, i, far[i]!);
  await game.getByRole("button", { name: "Check", exact: true }).tap();
  await expect(game.locator(".tray .card .kit-mark")).toHaveCount(4);
  await game.getByRole("button", { name: "Final check" }).tap();
  await game.getByRole("button", { name: "Tap again to lock in" }).tap();
  const want = expected(puzzle, order, far, far);
  expect(want.outcome).toBe("lost");
  await expect(results(page)).toContainText("Knocked off");
  await collapseResults(page);
  await expect(game.getByRole("list", { name: "Your pins and the real dates" })).toContainText(puzzle.events[1]!.label);
});

test("Purrcession: a picked card is placed mid-chart by the month buttons, then nudged by them", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle } = await open(page, request);
  await start(game, page);
  const earlier = game.getByRole("button", { name: "One month earlier" });
  const later = game.getByRole("button", { name: "One month later" });
  // Nothing picked: the month buttons do nothing yet.
  await expect(earlier).toBeDisabled();
  await expect(later).toBeDisabled();

  const mid = Math.floor((puzzle.values.length - 1) / 2);
  for (let ev = 0; ev < 4; ev++) {
    await card(game, puzzle, ev).tap();
    await expect(card(game, puzzle, ev)).toHaveAttribute("aria-pressed", "true");
    await expect(card(game, puzzle, ev)).not.toHaveClass(/placed/);
    await expect(later).toBeEnabled();
    await later.tap();
    await expect(card(game, puzzle, ev)).toHaveClass(/placed/);
    await expect.poll(async () => (await savedPins(page))[ev]).toBe(mid);
    // Once placed, the same buttons move the pin a month at a time.
    for (let i = 0; i < ev; i++) await earlier.tap();
    await expect.poll(async () => (await savedPins(page))[ev]).toBe(mid - ev);
    await card(game, puzzle, ev).tap();
  }
  await expect(game.locator(".tray .card.placed")).toHaveCount(4);
  await expect(game.getByRole("button", { name: "Check", exact: true })).toBeEnabled();
  expect(errors).toEqual([]);
});
