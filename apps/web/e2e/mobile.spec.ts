import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { PROTOCOL, PROTOCOL_VERSION } from "@purrhaps/sdk";
import { FINISHED_BOARDS } from "./mobile-finish";
import { finishBlindly, gameFrame, type MobileCheck, type MobileIssues, measureDocument, PHONES, report } from "./mobile";
import { FROZEN_NOW, queuedDayFiles, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";

/*
 * The mobile audit: every host page and every game's intro, first screen and
 * finished review on the 320×560 minimum and a 390×844 iPhone, checked for
 * sideways scrolling, 44px targets, 16px fields, readable text, controls
 * hidden under pinned bars and boxes that scroll inside the page.
 *
 * Known per-game problems are listed in KNOWN below and show up as
 * `test.fixme` (one per game and check) until the game's fix lands; the rest
 * of that game's checks still run. Remove an entry when its game is fixed.
 */

const PAGE_CHECKS: MobileCheck[] = ["overflow", "smallTargets", "smallInputs", "tinyText", "covered", "nestedScroll"];

/** Per-game issues found by the audit, waiting on each game's own fix, e.g. `"game-id": { tinyText: "11px labels" }`. */
const KNOWN: Record<string, Partial<Record<MobileCheck, string>>> = {};

/**
 * Single findings the owner decided to keep, matched by line so the rest of
 * the check still runs for that game. Each says whose decision and why.
 */
const ACCEPTED: Record<string, { line: RegExp; why: string }[]> = {
  slippurry: [{
    line: /^smallTargets: button\.cushion "Cushion \d+, on row \d+, column \d+" /,
    why: "a cushion on the floor fills its tile (35px on a 320px phone); the 7x7 room keeps its size (owner's decision, 2026-12)",
  }],
};

/** Scheduled games, from the queue. */
function scheduledGames(): string[] {
  const dir = fileURLToPath(new URL("../../../content/daily/", import.meta.url));
  const ids = new Set<string>();
  for (const file of queuedDayFiles().sort()) {
    const day = JSON.parse(readFileSync(`${dir}${file}`, "utf8")) as { puzzles: { game: string }[] };
    for (const p of day.puzzles) ids.add(p.game);
  }
  return [...ids];
}

function only(issues: MobileIssues, checks: readonly MobileCheck[]): Partial<MobileIssues> {
  return Object.fromEntries(checks.map((c) => [c, issues[c]]));
}

async function expectMobileFriendly(page: Page, where: string, checks = PAGE_CHECKS) {
  expect(report(only(await measureDocument(page), checks)), `${where} on ${page.viewportSize()!.width}px`).toEqual([]);
}

async function expectGameFriendly(page: Page, game: string, where: string, checks: readonly MobileCheck[]) {
  expect.soft(report(await measureDocument(page)), `host: ${where} on ${page.viewportSize()!.width}px`).toEqual([]);
  // A late tap can still be animating (a flip turns a row edge-on): measure settled boxes.
  await gameFrame(page).evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
      new Promise((done) => setTimeout(done, 3000)),
    ]),
  );
  const accepted = ACCEPTED[game] ?? [];
  const found = report(only(await measureDocument(gameFrame(page)), checks)).filter((l) => !accepted.some((a) => a.line.test(l)));
  expect.soft(found, `game: ${where} on ${page.viewportSize()!.width}px`).toEqual([]);
}

/** A stand-in game that speaks only the host protocol, so host checks never depend on a real game. */
const STUB_GAME = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<main style="font:16px sans-serif;padding:12px">${"<p>Review row</p>".repeat(20)}
  <button id="win" style="min-height:44px;font-size:16px">Stub win</button>
</main>
<script>
  var send = function (m) { parent.postMessage({ protocol: ${JSON.stringify(PROTOCOL)}, version: ${PROTOCOL_VERSION}, message: m }, "*"); };
  document.getElementById("win").onclick = function () {
    send({ type: "state", state: { done: true } });
    send({ type: "complete", outcome: "won", tries: 1, shareBody: "x", scoreLabel: "Solved in 1/1", score: 80, perfect: false });
  };
  send({ type: "ready" });
</script>`;

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

for (const [name, phone] of Object.entries(PHONES)) {
  test.describe(`host on ${name} (${phone.viewport.width}×${phone.viewport.height})`, () => {
    test.use({ ...phone, isMobile: true, hasTouch: true });

    test("covers the notch safely and never zooms on double tap", async ({ page }) => {
      await page.goto("/");
      expect(await page.locator('meta[name="viewport"]').getAttribute("content")).toContain("viewport-fit=cover");
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction)).toBe("manipulation");
    });

    // A guest's Sign in button (account-enabled builds, home only) still fits the one row, whatever the name.
    test("header controls share one row", async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("dg:v2:profile", JSON.stringify({
        id: "06250000-0000-4000-8000-000000000009", displayName: "Sir Reginald Fluffington", avatar: "ginger",
      })));
      for (const path of ["/", "/games/", "/spin/?game=time-warp&level=l1"]) {
        await page.goto(path);
        const header = page.locator("header").first();
        await expect(header.locator("button, a").first()).toBeVisible();
        if (path === "/") await expect(header.getByRole("button", { name: /Open Profile$/ })).toBeVisible();
        const rows = await header.evaluate((el) => [...el.querySelectorAll("button, a")]
          .map((c) => c.getBoundingClientRect())
          .filter((r) => r.width > 0 && r.height > 0)
          .map((r) => Math.round(r.top + r.height / 2)));
        expect(Math.max(...rows) - Math.min(...rows), `${path} header controls at ${page.viewportSize()!.width}px`).toBeLessThanOrEqual(2);
        if (path !== "/") await expect(header.getByText("Sign in")).toHaveCount(0);
      }
    });

    test("landing, profile, all days, a random game and legal", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("section.today")).toBeVisible();
      await expectMobileFriendly(page, "landing");
      await page.getByRole("button", { name: /Profile$/ }).tap();
      await expect(page.getByLabel("Display name")).toBeVisible();
      await expectMobileFriendly(page, "profile dialog");

      await page.goto("/games/");
      await expect(page.getByRole("heading", { name: "All days" })).toBeVisible();
      await expectMobileFriendly(page, "all days");

      await page.goto("/spin/?game=time-warp&level=l1");
      await expect(page.locator(".puzzle-meta")).toHaveText(/Level 1$/);
      await expectMobileFriendly(page, "random game");

      await page.goto("/how-to-play/");
      await expectMobileFriendly(page, "how to play");

      await page.goto("/privacy/");
      await expectMobileFriendly(page, "privacy");

      await page.goto("/terms/");
      await expectMobileFriendly(page, "terms");
    });

    test("play page, statistics, results sheet and feedback", async ({ page, request }) => {
      await serveAsToday(page, request, "time-warp");
      await page.route("**/cdn/games/*/*/index.html", (route) => route.fulfill({ contentType: "text/html", body: STUB_GAME }));
      await page.goto("/play/?p=1");
      const game = page.frameLocator('iframe[title="Daily puzzle"]');
      await expect(game.getByRole("button", { name: "Stub win" })).toBeVisible();
      await expectMobileFriendly(page, "play page");
      await page.getByRole("button", { name: "Statistics" }).tap();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectMobileFriendly(page, "statistics");
      await page.keyboard.press("Escape");

      await game.getByRole("button", { name: "Stub win" }).tap();
      await expect(results(page)).toBeVisible();
      await expectMobileFriendly(page, "results sheet");
      const feedback = page.getByRole("button", { name: "Something off? Tell us" });
      if (await feedback.count()) {
        await feedback.tap();
        await expect(page.getByRole("region", { name: "Playtest feedback" })).toBeVisible();
        await expectMobileFriendly(page, "feedback panel");
      }
      await collapseResults(page);
      await expectMobileFriendly(page, "collapsed results");
    });
  });
}

test.describe("games", () => {
  test.use({ ...PHONES.iphone, isMobile: true, hasTouch: true });

  for (const id of scheduledGames()) {
    const known = KNOWN[id] ?? {};
    const checks = PAGE_CHECKS.filter((c) => !known[c]);
    for (const [check, why] of Object.entries(known)) test.fixme(`${id}: ${check}: ${why}`, () => {});

    const open = async (page: Page, finished = false) => {
      const slot = await serveAsToday(page, page.request, id);
      const board = finished ? FINISHED_BOARDS[id]?.(slot.puzzle, slot.maxTries) : undefined;
      if (board !== undefined) {
        await page.addInitScript(([key, json]) => {
          if (window === window.top) localStorage.setItem(key, json);
        }, [`dg:v3:state:${slot.puzzleId}`, JSON.stringify(board)] as const);
        await page.goto("/play/?p=1");
        return null;
      }
      await page.goto("/play/?p=1");
      const start = page.frameLocator('iframe[title="Daily puzzle"]').getByRole("button", { name: "Start", exact: true });
      await expect(start).toBeVisible({ timeout: 15_000 });
      return start;
    };
    const atBothSizes = async (page: Page, where: string) => {
      await expectGameFriendly(page, id, where, checks);
      await page.setViewportSize(PHONES.min.viewport);
      await expectGameFriendly(page, id, where, checks);
      await page.setViewportSize(PHONES.iphone.viewport);
    };

    test(`${id}: intro and first screen`, async ({ page }) => {
      const start = (await open(page))!;
      await atBothSizes(page, `${id} intro`);
      await start.tap();
      await expect(start).toBeHidden();
      await atBothSizes(page, `${id} play`);
    });

    test(`${id}: finished review`, async ({ page }) => {
      test.setTimeout(150_000);
      const start = await open(page, true);
      if (start) {
        // No known finished board: play it out blindly.
        await start.tap();
        const finished = () => results(page).isVisible();
        expect(await finishBlindly(page, gameFrame(page), finished, 200), `${id} never finished`).toBe(true);
      }
      await expect(results(page)).toBeVisible({ timeout: 15_000 });
      // A last blind tap can land after the sheet opened: collapseResults leaves a collapsed sheet alone.
      await collapseResults(page);
      await expect(results(page).getByRole("button", { name: /^Show results/ })).toBeVisible();
      await atBothSizes(page, `${id} review`);
    });
  }
});
