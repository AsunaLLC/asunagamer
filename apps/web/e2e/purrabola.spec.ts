import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { catalogPath, type DailyCatalog, type DailyManifest, manifestPath, type SlotManifest } from "@purrhaps/core";
import { blanksOf, juggle, type Puzzle, resultOf, solutionOf } from "../../../games/purrabola/src/logic";
import { settled } from "./layout";
import { FROZEN_NOW, TODAY } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

// The smallest supported phone, so overflow and touch-target problems show up here first.
test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:purrabola";
const MAX = 2;

/**
 * Purrabola has no day in the queue yet (Mewtex schedules new games), so serve
 * its first level as puzzle 1 of today, the way `serveAsToday` serves a
 * scheduled game.
 */
async function serveLevelAsToday(page: Page, level = "l1"): Promise<SlotManifest> {
  const get = async <T>(path: string) => {
    const res = await page.request.get(`/cdn/${path}`);
    if (!res.ok()) throw new Error(`${path}: HTTP ${res.status()}`);
    return (await res.json()) as T;
  };
  const target = (await get<{ puzzle: SlotManifest }>(`levels/purrabola/${level}.json`)).puzzle;
  const today = await get<DailyManifest>(manifestPath(TODAY));
  const real = await get<DailyCatalog>(catalogPath());
  const puzzles = [target, ...today.puzzles.filter((p) => p.game.id !== target.game.id)].slice(0, 3).map((p, i) => ({ ...p, slot: i + 1 }));
  const days = real.days.map((d) => (d.puzzleNumber === TODAY ? { ...d, puzzles: puzzles.map(({ rules: _r, puzzle: _p, ...summary }) => summary) } : d));
  await page.addInitScript(() => {
    if (window !== window.top) return;
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("purrhaps:cdn:")) sessionStorage.removeItem(key);
  });
  await page.route(`**/cdn/${manifestPath(TODAY)}`, (route) => route.fulfill({ json: { ...today, puzzles } }));
  await page.route(`**/cdn/${catalogPath()}`, (route) => route.fulfill({ json: { ...real, days } }));
  return puzzles[0]!;
}

async function open(page: Page) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const slot = await serveLevelAsToday(page);
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, puzzle: slot.puzzle as Puzzle };
}

async function start(page: Page, game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Purrabola" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  await settled(page);
}

const handCard = (game: FrameLocator, h: number) => game.locator(`.hand [data-place-item]`).filter({ has: game.locator(".card-num", { hasText: new RegExp(`^${h}$`) }) }).first();
const gap = (game: FrameLocator, beat: number) => game.locator(`[data-place-target="beat-${beat}"]`);
const juggleButton = (game: FrameLocator) => game.getByRole("button", { name: /^Juggle/ });

/** The primary gesture: drag a card from the hand onto a gap with the pointer. */
async function drag(page: Page, game: FrameLocator, h: number, beat: number) {
  const c = handCard(game, h);
  await c.scrollIntoViewIfNeeded();
  await settled(page);
  const from = (await c.boundingBox())!;
  const to = (await gap(game, beat).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 12, { steps: 3 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect(gap(game, beat).locator("[data-place-item]")).toHaveCount(1);
}

/** The fallback: tap a card, then a gap. */
async function tapPlace(game: FrameLocator, h: number, beat: number) {
  await handCard(game, h).tap();
  await gap(game, beat).locator("button").first().tap();
  await expect(gap(game, beat).locator("[data-place-item]")).toHaveCount(1);
}

/** Two gap cards swapped: the first wrong deal that still uses only needed cards. */
function wrongDeal(p: Puzzle): number[] {
  const truth = solutionOf(p);
  const blanks = blanksOf(p);
  for (let a = 0; a < blanks.length; a++)
    for (let b = a + 1; b < blanks.length; b++) {
      const d = [...truth];
      [d[blanks[a]!], d[blanks[b]!]] = [d[blanks[b]!]!, d[blanks[a]!]!];
      if (!juggle(d).ok) return d;
    }
  throw new Error("no wrong deal");
}

const noOverflow = (game: FrameLocator) => game.locator("html").evaluate((el) => el.scrollWidth - el.clientWidth);

test("Purrabola: drag cards onto the gaps, resume, miss once, then juggle the working loop", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle } = await open(page);
  await start(page, game);
  const blanks = blanksOf(puzzle);
  const truth = solutionOf(puzzle);
  const wrong = wrongDeal(puzzle);
  expect(await noOverflow(game)).toBeLessThanOrEqual(0);

  // Juggle with gaps left says so and costs nothing.
  await juggleButton(game).tap();
  await expect(game.locator(".msg")).toContainText("Fill every gap first");
  await expect(game.locator(".tries-left")).toHaveText("2 tries left");

  // Deal the wrong loop: the first card by dragging, the rest by tapping.
  await drag(page, game, wrong[blanks[0]!]!, blanks[0]!);
  for (const b of blanks.slice(1)) await tapPlace(game, wrong[b]!, b);

  // The board is saved: a reload keeps it, with no intro.
  await expect
    .poll(async () => {
      const saved = await page.evaluate((k) => localStorage.getItem(k), STATE);
      const slots = (JSON.parse(saved ?? "{}") as { state?: { slots?: (number | null)[] }; slots?: (number | null)[] });
      const s = slots.state?.slots ?? slots.slots ?? [];
      return blanks.every((b) => typeof s[b] === "number");
    })
    .toBe(true);
  await page.reload();
  await expect(juggleButton(game)).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  for (const b of blanks) await expect(gap(game, b).locator(".card-num")).toHaveText(String(wrong[b]));

  // Run 1 crashes: the ring marks it, a try is gone.
  await juggleButton(game).tap();
  await expect(game.locator(".msg")).toContainText("Crash on beat", { timeout: 8_000 });
  await expect(game.locator(".beat.lands-crash").first()).toBeVisible();
  await expect(game.locator(".tries-left")).toHaveText("1 try left");

  // The same loop again is refused for free.
  await juggleButton(game).tap();
  await expect(game.locator(".msg")).toContainText("already juggled exactly this");
  await expect(game.locator(".tries-left")).toHaveText("1 try left");

  // Fix it: clear the board and deal the answer.
  await game.getByRole("button", { name: "Clear", exact: true }).tap();
  for (const b of blanks) await tapPlace(game, truth[b]!, b);
  await juggleButton(game).tap();

  const expected = resultOf({ slots: [], runs: [wrong, truth] }, puzzle, MAX)!;
  expect(expected).toMatchObject({ outcome: "won", scoreLabel: "Solved in 2/2", score: 70, perfect: false });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!, { timeout: 10_000 });
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);

  // The review: the working loop and both runs.
  await expect(game.locator(".review-title")).toHaveText("The working loop");
  await expect(game.locator(".review .pattern-row li")).toHaveText(truth.map(String));
  await expect(game.locator(".run-item")).toHaveCount(2);
  await expect(juggleButton(game)).toBeHidden();
  expect(await noOverflow(game)).toBeLessThanOrEqual(0);

  // A finished reload shows the review again and keeps the one result.
  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel!, { timeout: 10_000 });
  await expect(game.locator(".review-title")).toHaveText("The working loop");
  expect(errors).toEqual([]);
});

test("Purrabola: first-run working loop is Purrfect", async ({ page }) => {
  const { game, puzzle } = await open(page);
  await start(page, game);
  const truth = solutionOf(puzzle);
  for (const b of blanksOf(puzzle)) await tapPlace(game, truth[b]!, b);
  await juggleButton(game).tap();
  const expected = resultOf({ slots: [], runs: [truth] }, puzzle, MAX)!;
  expect(expected).toMatchObject({ outcome: "won", scoreLabel: "Solved in 1/2", perfect: true });
  const sheet = results(page);
  await expect(sheet).toContainText("Purrfect", { timeout: 10_000 });
  expect(await sharedBody(page)).toBe(expected.shareBody);
});

test("Purrabola is lost after two crashing runs, and the review shows the answer", async ({ page }) => {
  const { game, puzzle } = await open(page);
  await start(page, game);
  const blanks = blanksOf(puzzle);
  const truth = solutionOf(puzzle);
  const first = wrongDeal(puzzle);
  for (const b of blanks) await tapPlace(game, first[b]!, b);
  await juggleButton(game).tap();
  await expect(game.locator(".tries-left")).toHaveText("1 try left", { timeout: 8_000 });
  await expect(juggleButton(game)).toBeEnabled({ timeout: 8_000 });

  // Run 2: swap two other gaps back to the answer's neighbours: rotate the first deal's gap cards.
  const second = [...first];
  const heights = blanks.map((b) => first[b]!);
  heights.push(heights.shift()!);
  blanks.forEach((b, i) => (second[b] = heights[i]!));
  expect(juggle(second).ok).toBe(false);
  await game.getByRole("button", { name: "Clear", exact: true }).tap();
  for (const b of blanks) await tapPlace(game, second[b]!, b);
  await juggleButton(game).tap();

  const expected = resultOf({ slots: [], runs: [first, second] }, puzzle, MAX)!;
  expect(expected).toMatchObject({ outcome: "lost", scoreLabel: "Out of tries" });
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off", { timeout: 10_000 });
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".review .pattern-row li")).toHaveText(truth.map(String));
  await expect(game.locator(".decoys .card")).toHaveCount(puzzle.hand.length - blanks.length);
});
