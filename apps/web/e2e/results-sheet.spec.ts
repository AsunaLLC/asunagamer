import { type Locator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { settled } from "./layout";
import { FROZEN_NOW, finished, manifest, serveAsToday, TODAY } from "./queue";
import { collapseResults, expandResults, results } from "./results";
import { sharedText } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const LABEL = /Score \d+/;

test("Mewtex idles in the intro and results, but not in the watcher or with reduced motion", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  await serveAsToday(page, request, "time-warp");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  const moving = (cat: Locator) => cat.evaluate((el) => el.getAnimations({ subtree: true }).length);
  const intro = game.locator(".kit-intro-cat svg");
  await expect.poll(() => moving(intro)).toBeGreaterThan(0);
  expect(await moving(page.locator(".watcher-cat svg"))).toBe(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => moving(intro)).toBe(0);
  await game.getByRole("button", { name: "Start" }).tap();
  await game.getByText("Lock in order").tap();
  const cat = results(page).locator(".mewtex-says-cat svg");
  await expect(cat).toBeVisible();
  expect(await moving(cat)).toBe(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(() => moving(cat)).toBeGreaterThan(0);
});

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error("not laid out");
  return b;
}

/** At the end of the page the bar has its own row after the game: it never sits on the game's end. */
async function expectFrameAboveBar(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.scrollingElement!.scrollHeight));
  const bar = page.locator(".results-bar");
  await expect(bar).toHaveAttribute("data-stuck", "false");
  const frame = await box(page.locator('iframe[title="Daily puzzle"]'));
  expect(frame.y + frame.height).toBeLessThanOrEqual((await box(bar)).y + 1);
}

test("results dock under the game: collapse to see the review beside the score bar, re-expand and share", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  const first = await serveAsToday(page, request, "time-warp");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: "Start" }).tap();
  await game.getByText("Lock in order").tap();

  // Finishing opens the sheet expanded under the game and scrolls the page to it, with focus in it.
  const sheet = results(page);
  await expect(sheet.getByRole("button", { name: /^Hide results: Knocked off / })).toBeVisible();
  await expect(sheet).toBeFocused();
  // Each fact once: the bar holds the tier, the score and the next step; Mewtex stays smug on a loss.
  // (The Score tiers chart below is a legend, not a repeat.) No list of the day's games either.
  await expect(sheet.locator(".results-bar, .result-summary").getByText("Knocked off", { exact: true })).toHaveCount(1);
  await expect(sheet.getByText(/next/i)).toHaveCount(1);
  await expect(sheet.locator(".day-list")).toHaveCount(0);
  for (const p of (await manifest(request, TODAY)).puzzles.filter((p) => p.game.id !== first.game.id)) {
    await expect(sheet.locator(".results-body")).not.toContainText(p.title);
  }
  await expect(sheet.locator(".mewtex-says .mascot")).toHaveAttribute("data-mood", "smug");
  await expect(sheet.getByRole("region", { name: "Statistics" })).toBeVisible();
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  await expect(sheet.getByRole("button", { name: /^Hide results/ })).toHaveAttribute("aria-expanded", "true");

  // Escape collapses it to the bar and leaves focus on the toggle.
  await page.keyboard.press("Escape");
  const show = sheet.getByRole("button", { name: /^Show results/ });
  await expect(show).toBeFocused();
  await expect(show).toHaveAttribute("aria-expanded", "false");
  await expect(sheet.getByRole("region", { name: "Statistics" })).toBeHidden();
  expect(await ring(page)).toEqual({ block: "none", chevron: "solid" });

  // The bar keeps the tier, score and the day's next step in view, with 44px targets.
  await expect(show).toContainText("Knocked off");
  await expect(show).toContainText(LABEL);
  const next = sheet.getByRole("link", { name: /^Next: / });
  await expect(next).toBeVisible();
  for (const target of [show, next]) expect((await box(target)).height).toBeGreaterThanOrEqual(44);
  expect((await box(next)).x + (await box(next)).width).toBeLessThanOrEqual(320);

  // The game's review sits above the bar, all the way to its last row, and its controls work.
  await expectFrameAboveBar(page);
  const review = game.getByRole("region", { name: "Your result" });
  await expect(review).toContainText("Real timeline");
  const lastRow = await box(review.locator(".tw-row").last());
  expect(lastRow.y + lastRow.height).toBeLessThanOrEqual((await box(page.locator(".results-bar"))).y + 1);
  // Scrolled back up the game, the bar rides along at the bottom of the screen.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator(".results-bar")).toHaveAttribute("data-stuck", "true");
  const pinned = await box(page.locator(".results-bar"));
  expect(pinned.y + pinned.height).toBeCloseTo(560, 0);
  await expect(next).toBeInViewport();
  await review.getByRole("tab", { name: "Your order" }).tap();
  await expect(review.getByRole("tab", { name: "Your order" })).toHaveAttribute("aria-selected", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);

  // One tap brings everything back, and leaves no focus ring behind (nor a stuck hover fill).
  await sheet.getByRole("button", { name: /^Show results/ }).tap();
  await expect(sheet.getByRole("button", { name: /^Hide results/ })).toHaveAttribute("aria-expanded", "true");
  expect(await ring(page)).toEqual({ block: "none", chevron: "none" });
  await expect(sheet.locator(".results-toggle")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await expect(sheet.getByRole("button", { name: "Something off? Tell us" })).toBeVisible();
  // Mid-day the countdown to tomorrow would compete with Next: it waits until all three are done.
  await expect(sheet).not.toContainText("Next puzzles in");

  // The Statistics button reopens a collapsed sheet too.
  await collapseResults(page);
  await page.getByRole("button", { name: "Statistics" }).tap();
  await expect(sheet).toBeFocused();
  await expect(sheet.getByRole("button", { name: /^Hide results/ })).toBeVisible();

  // Closing the rules on a finished puzzle never sends focus into the game hidden under the sheet.
  await page.getByRole("button", { name: "How to play" }).tap();
  await expect(page.getByRole("dialog", { name: "How to play Time Warp" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator('iframe[title="Daily puzzle"]')).not.toBeFocused();

  // Finish the rest of the day, then reopen this puzzle from /games/: it opens the same way, now with Share.
  const others = (await manifest(request, TODAY)).puzzles.filter((p) => p.game.id !== first.game.id).slice(0, 2);
  const seeded = others.map((p, i) =>
    finished(TODAY, i + 2, p.game.id, { shareBody: "🐾", ...(p.puzzleId !== p.game.id ? { puzzleId: p.puzzleId } : {}) }),
  );
  await page.evaluate((extra) => {
    const map = JSON.parse(localStorage.getItem("dg:v3:results") ?? "{}") as Record<string, unknown>;
    for (const r of extra) map[r.puzzleId ?? r.gameId] = r;
    localStorage.setItem("dg:v3:results", JSON.stringify(map));
  }, seeded);
  await page.goto("/games/");
  await page.locator(`.game-row[data-puzzle-number="${TODAY}"]`).tap();
  await expect(page).toHaveURL(new RegExp(`/play/\\?n=${TODAY}&p=1$`));
  await expect(sheet.getByRole("button", { name: "Share score" })).toBeVisible();
  await expect(sheet).toContainText("Next puzzles in");
  await expect(sheet.locator(".day-list")).toHaveCount(0);
  await expect(sheet).toBeFocused();
  await expect(review).toContainText("Real timeline");
  await collapseResults(page);
  await expectFrameAboveBar(page);
  await review.getByRole("tab", { name: "Real timeline" }).tap();
  await expect(review.locator(".tw-row").first()).toContainText("Toy Story");
  const text = await sharedText(page);
  expect(text).toMatch(new RegExp(`^Purrhaps #${TODAY} · `));
  expect(text).toContain("Time Warp");

  // Reloading the finished puzzle reopens the sheet expanded, straight from this device's results.
  // The game then loads and reports its result again: the first result stands and the sheet
  // stays as the player left it: collapsed, with focus where they left it. (Hold the game back to collapse first.)
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/cdn/games/time-warp/**", async (route) => {
    await held;
    await route.continue();
  });
  await page.reload();
  await expect(sheet.getByRole("button", { name: /^Hide results/ })).toBeVisible();
  await expect(sheet).toBeFocused();
  await settled(page);
  await collapseResults(page);
  await expect(page.locator(".results-body")).toBeHidden();
  const toggle = sheet.getByRole("button", { name: /results: / });
  await expect(toggle).toBeFocused();
  release();
  await expect(review).toContainText("Real timeline");
  await page.waitForTimeout(600);
  await expect(page.locator(".results-body")).toBeHidden();
  await expect(toggle).toBeFocused();
  await page.unroute("**/cdn/games/time-warp/**");
  await expandResults(page);

  // Wide screens put the expanded sheet beside the game instead of over it.
  await page.setViewportSize({ width: 1280, height: 800 });
  const frame = await box(page.locator('iframe[title="Daily puzzle"]'));
  const side = await box(sheet);
  expect(side.x).toBeGreaterThanOrEqual(frame.x + frame.width);
  await expect(sheet.getByTestId("stat-played")).toBeVisible();
  await review.getByRole("tab", { name: "Your order" }).click();
  await expect(review.getByRole("tab", { name: "Your order" })).toHaveAttribute("aria-selected", "true");
});

test("a long tier never runs under the chevron, whatever the action and the width", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  const day = await manifest(request, TODAY);
  const first = day.puzzles[0]!;
  // A loss ("Knocked off") with the next puzzle's title as the action: the widest bar there is.
  await page.addInitScript((r) => {
    if (window === window.top) localStorage.setItem("dg:v3:results", JSON.stringify({ [r.puzzleId ?? r.gameId]: r }));
  }, finished(TODAY, 1, first.game.id, { outcome: "lost", tries: 5, maxTries: 5, score: 0, perfect: false, scoreLabel: "Out of tries" }));
  await page.goto("/play/?p=1");
  const sheet = results(page);
  // Stand in the longest real title, so the Next button wants all the room it can get.
  await sheet.locator(".results-action-label").evaluate((el) => (el.textContent = "The Longest Possible Puzzle Title"));
  for (const width of [320, 390, 1000, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    const tier = sheet.locator(".results-tier");
    await expect(tier).toHaveText("Knocked off");
    const pill = await box(tier);
    const chevron = await box(sheet.locator(".results-chevron"));
    const action = await box(sheet.getByRole("link", { name: /^Next: / }));
    expect(pill.x + pill.width, `pill vs chevron at ${width}px`).toBeLessThanOrEqual(chevron.x);
    expect(chevron.x + chevron.width, `chevron vs action at ${width}px`).toBeLessThanOrEqual(action.x);
    expect(await tier.evaluate((el) => el.scrollWidth <= el.clientWidth), `whole tier shows at ${width}px`).toBe(true);
    const score = sheet.locator(".results-bar-score");
    expect(await score.evaluate((el) => el.scrollWidth <= el.clientWidth), `whole score shows at ${width}px`).toBe(true);
    expect(action.height).toBeGreaterThanOrEqual(44);
  }
});

/** The toggle's focus ring, which sits on its round chevron. */
const ring = (page: Page) =>
  page.evaluate(() => ({
    block: getComputedStyle(document.querySelector(".results-toggle")!).outlineStyle,
    chevron: getComputedStyle(document.querySelector(".results-chevron")!).outlineStyle,
  }));

test.describe("on a desktop with a mouse", () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });

  test("the keyboard ring sits on the chevron, and a click never leaves one behind", async ({ page, request }) => {
    await page.clock.setFixedTime(FROZEN_NOW);
    const first = (await manifest(request, TODAY)).puzzles[0]!;
    await page.addInitScript((r) => {
      if (window === window.top) localStorage.setItem("dg:v3:results", JSON.stringify({ [r.puzzleId ?? r.gameId]: r }));
    }, finished(TODAY, 1, first.game.id, { outcome: "lost", tries: 5, maxTries: 5, score: 0, perfect: false, scoreLabel: "Out of tries" }));
    await page.goto("/play/?p=1");
    const sheet = results(page);
    await expect(sheet).toBeFocused();
    await settled(page);

    // Escape collapses from the keyboard: focus lands on the toggle, ringed at its chevron, never around the block.
    await page.keyboard.press("Escape");
    const toggle = sheet.getByRole("button", { name: /^Show results/ });
    await expect(toggle).toBeFocused();
    expect(await ring(page)).toEqual({ block: "none", chevron: "solid" });

    // The mouse takes over: no ring, open or closed, even though focus never left the toggle.
    await toggle.hover();
    await toggle.click();
    await expect(sheet.getByRole("button", { name: /^Hide results/ })).toBeFocused();
    expect(await ring(page)).toEqual({ block: "none", chevron: "none" });
    await sheet.getByRole("button", { name: /^Hide results/ }).click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(await ring(page)).toEqual({ block: "none", chevron: "none" });

    // Back on the keyboard, the ring comes back.
    await toggle.press("Enter");
    await page.keyboard.press("Escape");
    await expect(toggle).toBeFocused();
    expect(await ring(page)).toEqual({ block: "none", chevron: "solid" });
  });
});
