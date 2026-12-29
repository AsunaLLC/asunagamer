import { type Locator, type Page } from "@playwright/test";
import { ACCOUNTS_BUILD, expect, test } from "./fixtures";
import { settled } from "./layout";
import { FROZEN_NOW, finished, manifest, serveAsToday, TODAY } from "./queue";
import { collapseResults, expandResults, results } from "./results";
import { sharedText } from "./share";
import { catalogPath, type DailyCatalog, type LevelCatalog, levelCatalogPath } from "@purrhaps/core";
import { type LineKind, linesOf } from "@purrhaps/theme";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

// Time Warp: a score when sorted, otherwise how close it got ("5/8 in the right spot").
const LABEL = /Score \d+|\d\/8 in the right spot/;

test("Mewtex idles in the intro and results, but not on the perch or with reduced motion", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  await serveAsToday(page, request, "time-warp");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  const moving = (cat: Locator) => cat.evaluate((el) => el.getAnimations({ subtree: true }).length);
  const intro = game.locator(".kit-intro-cat svg");
  await expect.poll(() => moving(intro)).toBeGreaterThan(0);
  expect(await moving(page.locator(".perch-cat svg"))).toBe(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => moving(intro)).toBe(0);
  await game.getByRole("button", { name: "Start" }).tap();
  // Time Warp takes two submissions; the dealt order is never right.
  await game.getByText("Submit order").tap();
  await game.getByText("Submit order").tap();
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
  // Time Warp takes two submissions; the dealt order is never right.
  await game.getByText("Submit order").tap();
  await game.getByText("Submit order").tap();

  // Finishing opens the sheet expanded under the game and scrolls the page to it, with focus in it.
  const sheet = results(page);
  await expect(sheet.getByRole("button", { name: /^Hide results: Knocked off / })).toBeVisible();
  await expect(sheet).toBeFocused();
  // Each fact once: the bar holds the tier, the score and the next step; Mewtex stays smug on a loss.
  // No score tiers chart and no list of the day's games either.
  await expect(sheet.getByText("Knocked off", { exact: true })).toHaveCount(1);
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
  // The sheet ends the page, and pulled past it (iOS rubber band) the drawer goes on: painted
  // below the page by its ::before/::after strips, which add nothing to the scroll length.
  const end = await page.evaluate(() => {
    const el = document.querySelector(".results-sheet")!;
    const after = getComputedStyle(el, "::after");
    return {
      // Layout boxes, not scrollHeight: the tier's finish stamp briefly scales past the page's end.
      gap: document.body.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom,
      shadow: after.boxShadow,
      clip: after.clipPath,
    };
  });
  expect(Math.abs(end.gap)).toBeLessThanOrEqual(1);
  expect(end.shadow).not.toBe("none");
  expect(end.clip).toContain("inset");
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
  await expect(sheet.getByRole("button", { name: "Something off? Tell us" })).toHaveCount(ACCOUNTS_BUILD ? 1 : 0);
  // Mid-day the countdown to tomorrow would compete with Next: it waits until all three are done.
  await expect(sheet).not.toContainText("Next puzzles in");
  // So does the random game: Next is the next step until the day is done.
  await expect(sheet.getByRole("button", { name: "Spin a random game" })).toHaveCount(0);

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
  // Not the load event: the held-back game's frame can keep it waiting until the test lets the game go.
  await page.reload({ waitUntil: "domcontentloaded" });
  // Expanded from the stored result. (It scrolls into view once the game above has its height,
  // which this held-back game never gets, so the bar may still be pinned: check the body, not the label.)
  await expect(page.locator(".results-body")).toBeVisible();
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

/** Every published game's title: any of them can be the next puzzle. */
async function allTitles(request: Parameters<typeof manifest>[0]): Promise<string[]> {
  const daily = (await (await request.get(`/cdn/${catalogPath()}`)).json()) as DailyCatalog;
  const levels = (await (await request.get(`/cdn/${levelCatalogPath()}`)).json()) as LevelCatalog;
  return [...new Set([...daily.days.flatMap((d) => d.puzzles.map((p) => p.title)), ...levels.games.map((g) => g.title)])];
}

/**
 * The Next button with each title in turn, measured in the page once it has laid out: what's cut
 * short, clipped by an ancestor, or outside the bar or the screen.
 */
async function nextBoxProblems(action: Locator, titles: readonly string[]): Promise<string[]> {
  return action.evaluate(async (el, titles) => {
    const frame = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    const label = el.querySelector<HTMLElement>(".results-action-label")!;
    const bar = el.closest<HTMLElement>(".results-bar")!;
    const inside = (r: DOMRect, o: { top: number; bottom: number; left: number; right: number }) =>
      r.top >= o.top - 0.5 && r.bottom <= o.bottom + 0.5 && r.left >= o.left - 0.5 && r.right <= o.right + 0.5;
    const problems: string[] = [];
    for (const title of titles) {
      label.textContent = title;
      await frame();
      const says = (what: string) => problems.push(`${title} at ${window.innerWidth}px: ${what}`);
      for (const text of el.querySelectorAll<HTMLElement>(".results-action-kicker, .results-action-label")) {
        if (text.scrollWidth > text.clientWidth + 0.5) says(`"${text.textContent}" is cut short`);
        const range = document.createRange();
        range.selectNodeContents(text);
        for (let a: HTMLElement | null = text; a && a !== document.body; a = a.parentElement) {
          const style = getComputedStyle(a);
          if (style.overflowX === "visible" && style.overflowY === "visible" && style.clipPath === "none") continue;
          const r = a.getBoundingClientRect();
          const box = { top: r.top + a.clientTop, left: r.left + a.clientLeft, bottom: r.top + a.clientTop + a.clientHeight, right: r.left + a.clientLeft + a.clientWidth };
          for (const line of range.getClientRects()) if (!inside(line, box)) says(`"${text.textContent}" is clipped by .${a.className}`);
        }
        // The text sits inside the button.
        for (const line of range.getClientRects()) if (!inside(line, el.getBoundingClientRect())) says(`"${text.textContent}" spills out of the button`);
      }
      const button = el.getBoundingClientRect();
      const row = bar.getBoundingClientRect();
      // Its hard shadow too (2px), pressed or not.
      const shadowed = new DOMRect(button.x, button.y, button.width + 2, button.height + 2);
      if (!inside(shadowed, row)) says("the button sticks out of the bar");
      if (!inside(shadowed, { top: 0, left: 0, bottom: window.innerHeight, right: window.innerWidth })) says("the button is off the screen");
      for (const part of bar.querySelectorAll<HTMLElement>(".results-tier, .results-bar-score, .results-chevron")) {
        if (!inside(part.getBoundingClientRect(), row)) says(`.${part.className} sticks out of the bar`);
      }
      if (bar.querySelector(".results-toggle")!.getBoundingClientRect().right > button.left + 0.5) says("the button overlaps the score");
    }
    return problems;
  }, titles);
}

// The bar's Next names the next game. Every title must show whole (on two lines if it needs them):
// never cut short with an ellipsis or clipped, beside the widest scores, after puzzle 1 and 2.
test("the Next button shows every game's whole title beside any score, at every phone width and on desktop", async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(FROZEN_NOW);
  const titles = await allTitles(request);
  expect(titles.length).toBeGreaterThanOrEqual(20);
  const day = await manifest(request, TODAY);
  await page.route("**/cdn/games/**", (route) => route.abort());
  const scores = {
    "a loss": { outcome: "lost", tries: 6, maxTries: 6, score: 0, scoreLabel: "Out of tries" },
    "a two-line score": { outcome: "won", score: 55, scoreLabel: "9 moves (Purrfect in 7)" },
  } as const;
  const problems: string[] = [];
  for (const [after, done] of [[1, [1]], [2, [1, 2]]] as const) {
    for (const [kind, extras] of Object.entries(scores)) {
      const seed = done.map((n) => {
        const p = day.puzzles[n - 1]!;
        return finished(TODAY, n, p.game.id, { puzzleId: p.puzzleId, ...extras });
      });
      await page.evaluate(() => localStorage.clear()).catch(() => {});
      await page.addInitScript((rs) => {
        if (window === window.top) localStorage.setItem("dg:v3:results", JSON.stringify(Object.fromEntries(rs.map((r) => [r.puzzleId ?? r.gameId, r]))));
      }, seed);
      await page.goto(`/play/?p=${after}`);
      const action = results(page).getByRole("link", { name: /^Next: / });
      await expect(action).toBeVisible();
      for (const width of [320, 360, 390, 430, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        for (const p of await nextBoxProblems(action, titles)) problems.push(`after puzzle ${after}, ${kind}: ${p}`);
      }
    }
  }
  expect(problems).toEqual([]);

  // The keyboard's ring stays inside the bar too, so it shows even while the bar rides the screen's bottom edge.
  await page.setViewportSize({ width: 320, height: 560 });
  const action = results(page).getByRole("link", { name: /^Next: / });
  await action.evaluate((el) => (el.querySelector(".results-action-label")!.textContent = "Tabby of Contents"));
  await results(page).locator(".results-toggle").focus();
  await page.keyboard.press("Tab");
  await expect(action).toBeFocused();
  const ring = await action.evaluate((el) => {
    const s = getComputedStyle(el);
    const out = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
    const r = el.getBoundingClientRect();
    const bar = el.closest(".results-bar")!.getBoundingClientRect();
    return { top: r.top - out - bar.top, bottom: bar.bottom - (r.bottom + out), style: s.outlineStyle };
  });
  expect(ring.style).toBe("solid");
  expect(ring.top).toBeGreaterThanOrEqual(-0.5);
  expect(ring.bottom).toBeGreaterThanOrEqual(-0.5);
});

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

test("the Purr Meter's total can't be mistaken for a game's own N/300 line", async ({ page, request }) => {
  // The user's day #4: Pecking Order solved on its last try (Cleared, 40), then Common Thread at
  // 200/300 points (Good, 67). The meter is 107; the "200/300" on the sheet is the game's own line.
  await page.clock.setFixedTime(FROZEN_NOW);
  const [one, two] = (await manifest(request, TODAY)).puzzles;
  const seed = [
    finished(TODAY, 1, one!.game.id, { tries: 3, maxTries: 3, score: 40, perfect: false, scoreLabel: "Solved in 3/3", ...(one!.puzzleId !== one!.game.id ? { puzzleId: one!.puzzleId } : {}) }),
    finished(TODAY, 2, two!.game.id, { tries: 9, maxTries: 12, score: 67, perfect: false, scoreLabel: "200/300 points", ...(two!.puzzleId !== two!.game.id ? { puzzleId: two!.puzzleId } : {}) }),
  ];
  await page.addInitScript((rs) => {
    if (window !== window.top) return;
    localStorage.setItem("dg:v3:results", JSON.stringify(Object.fromEntries(rs.map((r) => [r.puzzleId ?? r.gameId, r]))));
  }, seed);
  await page.route("**/cdn/games/**", (route) => route.abort());
  await page.goto("/play/?p=2");
  const sheet = results(page);
  await expect(sheet.getByRole("button", { name: "Hide results: Good 200/300 points" })).toBeVisible();
  const meter = sheet.getByTestId("purr-meter");
  await expect(meter.getByRole("meter")).toHaveAttribute("aria-valuenow", "107");
  // The meter names its number as the day's total, in words that aren't the game's "N/300" form.
  await expect(meter.getByTestId("purr-meter-total")).toHaveText("Day total 107 of 300");
  const outOf300 = (await sheet.innerText()).match(/\b\d+\/300\b/g) ?? [];
  expect(outOf300, "the only N/300 on the sheet is the game's own line").toEqual(["200/300"]);
});

/** The element's box, fully inside the screen (and `within`, if given) for every line it shows. */
/** Sub-pixel layout rounding (a box can land 0.00003px past an edge it sits on): not a clipped bubble. */
const EDGE_SLACK = 1;

async function expectBubbleFits(bubble: Locator, lines: readonly string[], within?: Locator) {
  // One pass in the page: show each line, let the re-measure (ResizeObserver, fonts) land by waiting
  // frames until the bubble stops moving, then read its box. Settled by construction, and one round
  // trip per width instead of several per line, so a loaded machine can't time it out.
  const area = within ? await within.elementHandle() : null;
  const seen = await bubble.evaluate(
    async (el, { lines, area }) => {
      const frame = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
      const out = [];
      for (const line of lines) {
        el.textContent = line;
        let rect = el.getBoundingClientRect();
        for (let i = 0; i < 20; i++) {
          await frame();
          const next = el.getBoundingClientRect();
          const still = next.left === rect.left && next.right === rect.right && next.top === rect.top && next.bottom === rect.bottom;
          rect = next;
          if (still) break;
        }
        const a = area?.getBoundingClientRect();
        out.push({ line, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, fits: el.scrollWidth <= el.clientWidth, screen: window.innerWidth, areaLeft: a?.left, areaRight: a?.right, areaTop: a?.top, areaBottom: a?.bottom });
      }
      return out;
    },
    { lines: [...lines], area },
  );
  for (const b of seen) {
    expect(b.left, `left edge on screen: ${b.line}`).toBeGreaterThanOrEqual(-EDGE_SLACK);
    expect(b.right, `right edge on screen: ${b.line}`).toBeLessThanOrEqual(b.screen + EDGE_SLACK);
    expect(b.fits, `text fits: ${b.line}`).toBe(true);
    if (b.areaLeft !== undefined && b.areaRight !== undefined) {
      expect(b.left, `inside the sheet: ${b.line}`).toBeGreaterThanOrEqual(b.areaLeft - EDGE_SLACK);
      expect(b.right, `inside the sheet: ${b.line}`).toBeLessThanOrEqual(b.areaRight + EDGE_SLACK);
    }
    if (b.areaTop !== undefined && b.areaBottom !== undefined) {
      expect(b.top, `inside vertically: ${b.line}`).toBeGreaterThanOrEqual(b.areaTop - EDGE_SLACK);
      expect(b.bottom, `inside vertically: ${b.line}`).toBeLessThanOrEqual(b.areaBottom + EDGE_SLACK);
    }
  }
}

const longest = (kinds: LineKind[], n = 3) => kinds.flatMap((k) => [...linesOf(k)].sort((a, b) => b.length - a.length).slice(0, n));

test("Mewtex's bubbles stay on screen on phones: the results sheet's and the perch's", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  const day = await manifest(request, TODAY);
  const first = day.puzzles[0]!;
  await page.addInitScript((r) => {
    if (window === window.top) localStorage.setItem("dg:v3:results", JSON.stringify({ [r.puzzleId ?? r.gameId]: r }));
  }, finished(TODAY, 1, first.game.id, { score: 90, perfect: false, scoreLabel: "Score 90" }));
  await page.route("**/cdn/games/**", (route) => route.abort());
  await page.goto("/play/?p=1");
  const sheet = results(page);
  const bubble = sheet.locator(".mewtex-says .bubble");
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await expectBubbleFits(bubble, longest(["great", "good", "won", "scraped", "lost", "meterBeat", "meterShort"]), sheet);
  }

  // While playing, Mewtex comments from its perch, with the cat taking the strip's right end.
  await page.unroute("**/cdn/games/**");
  await serveAsToday(page, request, "common-thread");
  await page.evaluate(() => localStorage.removeItem("dg:v3:results"));
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: "Start" }).tap();
  await game.getByRole("textbox", { name: "Your guess" }).fill("whiskers");
  await game.getByRole("button", { name: "Guess", exact: true }).tap();
  const shown = page.locator(".perch-bubble.visible");
  await expect(shown).not.toBeEmpty();
  // A line shows for 3.5 seconds of real time, less than measuring every line at three widths takes
  // under load. Once it has gone, show each line the way the Perch does (its class and its text):
  // the same placement, with no timer to race.
  await expect(shown).toHaveCount(0, { timeout: 10_000 });
  const perch = page.locator(".perch-bubble");
  await perch.evaluate((el) => el.classList.add("visible"));
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await expectBubbleFits(perch, longest(["firstMove", "watch", "lowLives", "lastLife", "idle", "wake", "back", "handoffGood", "handoffBad", "finalPuzzle"]), page.locator(".perch"));
  }
});
