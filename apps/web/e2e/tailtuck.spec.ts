import { expect, type APIRequestContext, type FrameLocator, type Page, test } from "@playwright/test";
import { catalogPath, type DailyManifest, type LevelManifest, levelManifestPath, manifestPath } from "@purrhaps/core";
import type { Puzzle } from "../../../games/tailtuck/src/content";
import { boardOf, check, resultOf, type State } from "../../../games/tailtuck/src/logic";
import type { Span } from "../../../games/tailtuck/src/text";
import { settled } from "./layout";
import { catalog, FROZEN_NOW, manifest, TODAY } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

/**
 * Tailtuck ships with levels and no scheduled day yet, so serve its first level as today's
 * puzzle 1 (followed by today's other puzzles), the way `serveAsToday` does for a queued game.
 */
async function serveLevelAsToday(page: Page, request: APIRequestContext, game: string, level: string) {
  const res = await request.get(`/cdn/${levelManifestPath(game, level)}`);
  expect(res.ok(), `${game}/${level} is not published`).toBe(true);
  const target = ((await res.json()) as LevelManifest).puzzle;
  const today = await manifest(request, TODAY);
  const puzzles = [target, ...today.puzzles.filter((p) => p.game.id !== game)].slice(0, 3).map((p, i) => ({ ...p, slot: i + 1 }));
  const served: DailyManifest = { ...today, puzzles };
  const real = await catalog(request);
  const days = real.days.map((d) =>
    d.puzzleNumber === TODAY ? { ...d, puzzles: puzzles.map(({ rules: _r, puzzle: _p, ...summary }) => summary) } : d,
  );
  await page.addInitScript(() => {
    if (window !== window.top) return;
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("purrhaps:cdn:")) sessionStorage.removeItem(key);
  });
  await page.route(`**/cdn/${manifestPath(TODAY)}`, (route) => route.fulfill({ json: served }));
  await page.route(`**/cdn/${catalogPath()}`, (route) => route.fulfill({ json: { ...real, days } }));
  return puzzles[0]!;
}

const STATE = "dg:v3:state:tailtuck";

async function open(page: Page, request: APIRequestContext) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const slot = await serveLevelAsToday(page, request, "tailtuck", "l1");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  const puzzle = slot.puzzle as Puzzle;
  return { game, puzzle, board: boardOf(puzzle) };
}

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Tailtuck" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
}

const letter = (game: FrameLocator, i: number) => game.locator(`.story .l[data-i="${i}"]`);
const checkButton = (game: FrameLocator) => game.getByRole("button", { name: "Check", exact: true });
const livesText = (game: FrameLocator) => game.locator(".lives-left");

/** The primary gesture: press on the first letter and drag to the last. */
async function drag(page: Page, game: FrameLocator, [s, e]: Span) {
  const a = (await letter(game, s).boundingBox())!;
  const b = (await letter(game, e - 1).boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

/** The fallback: tap the first letter, then the last. */
async function tapRun(game: FrameLocator, [s, e]: Span) {
  await letter(game, s).tap();
  await letter(game, e - 1).tap();
}

/** A run of five letters that crosses a gap and is none of the hidden words. */
function misses(board: ReturnType<typeof boardOf>, count: number): Span[] {
  const out: Span[] = [];
  for (let s = 0; out.length < count; s += 6) {
    const span: Span = [s, s + 5];
    const crosses = board.letters.word[s] !== board.letters.word[s + 4];
    if (crosses && !board.hidden.some((h) => h.span[0] < span[1] && span[0] < h.span[1])) out.push(span);
  }
  return out;
}

test("Tailtuck: drag and tap runs, refusals are free, resume mid-hunt, find all six", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, board } = await open(page, request);
  await start(game);
  await settled(page);
  await expect(livesText(game)).toHaveText("4 lives left");
  await expect(checkButton(game)).toBeDisabled();
  await expect(game.locator(".theme")).toContainText("shows after 3 more finds");
  // Every letter is its own target: no ligature (the "fl" in "fled") may fold one into zero width.
  const widths = await game.locator(".story .l").evaluateAll((ls) => ls.map((l) => l.getBoundingClientRect().width));
  expect(widths.filter((w) => w < 4)).toEqual([]);

  const [first, ...rest] = board.hidden.map((h) => h.span);
  let state: State = { checks: [] };

  // Drag across the first hidden word: it's picked, then found.
  await drag(page, game, first!);
  await expect(game.locator(".picked")).toHaveText(board.hidden[0]!.word.toUpperCase());
  await checkButton(game).tap();
  state = check(state, first!);
  await expect(game.locator(".slot.filled")).toHaveCount(1);
  await expect(game.locator(".story .l.found")).toHaveCount(first![1] - first![0]);
  await expect(livesText(game)).toHaveText("4 lives left");

  // A run inside one word is refused for free.
  const r = board.letters.chars.indexOf("radiator");
  await tapRun(game, [r, r + 5]);
  await checkButton(game).tap();
  await expect(game.locator(".kit-message")).toContainText("inside one word");
  await expect(livesText(game)).toHaveText("4 lives left");

  // A wrong run (tap fallback) costs a life.
  const [miss] = misses(board, 1);
  await game.getByRole("button", { name: "Clear", exact: true }).tap();
  await tapRun(game, miss!);
  await checkButton(game).tap();
  state = check(state, miss!);
  await expect(livesText(game)).toHaveText("3 lives left");
  await expect(game.locator(".misses .miss")).toHaveCount(1);

  // Mid-hunt reload: no intro, the find and the life are kept.
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STATE)).toContain(`[${miss![0]},${miss![1]}]`);
  await page.reload();
  await expect(livesText(game)).toHaveText("3 lives left", { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.locator(".slot.filled")).toHaveCount(1);
  await settled(page);

  // Two more finds show the theme; then the rest.
  for (const [i, span] of rest.entries()) {
    await tapRun(game, span);
    await checkButton(game).tap();
    state = check(state, span);
    if (i === 1) await expect(game.locator(".theme.shown")).toContainText("Rivers");
  }

  const expected = resultOf(state, board)!;
  expect(expected).toMatchObject({ outcome: "won", scoreLabel: "6/6 found", perfect: true });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".review-word.found")).toHaveCount(6);
  await expect(checkButton(game)).toBeHidden();
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("Tailtuck is lost on the fourth wrong check, and a finished reload shows the review", async ({ page, request }) => {
  const { game, board } = await open(page, request);
  await start(game);
  await settled(page);
  let state: State = { checks: [] };
  // Keyboard: arrows move, Shift plus arrows extend, Enter checks.
  const story = game.getByRole("application");
  for (const span of misses(board, 4)) {
    await story.focus();
    await story.press("Escape");
    for (let i = 0; i <= span[0]; i++) await story.press("ArrowRight");
    for (let i = span[0] + 1; i < span[1]; i++) await story.press("Shift+ArrowRight");
    await expect(game.locator(".picked")).toHaveText(board.letters.chars.slice(span[0], span[1]).toUpperCase());
    await story.press("Enter");
    state = check(state, span);
  }
  const expected = resultOf(state, board)!;
  expect(expected).toMatchObject({ outcome: "lost", scoreLabel: "0/6 found" });
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".review-word.revealed")).toHaveCount(6);
  await expect(game.locator(".story .l.revealed").first()).toBeVisible();

  await page.reload();
  await expect(game.locator(".review-word.revealed")).toHaveCount(6, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(sheet).toContainText(expected.scoreLabel!);
});
