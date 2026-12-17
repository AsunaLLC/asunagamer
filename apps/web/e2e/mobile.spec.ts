import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { PROTOCOL, PROTOCOL_VERSION } from "@purrhaps/sdk";
import { encodeLink } from "../src/social/links";
import { finishBlindly, gameFrame, type MobileCheck, type MobileIssues, measureDocument, PHONES, report } from "./mobile";
import { FROZEN_NOW, manifest, queuedDayFiles, serveAsToday, TODAY } from "./queue";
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

/** Per-game issues found by the audit, waiting on each game's own fix. */
const KNOWN: Record<string, Partial<Record<MobileCheck, string>>> = {
  "time-warp": { tinyText: "10px \"you put\" in the review" },
  "wiki-pulse": { tinyText: "11px subject kinds, source line and verdicts" },
  curiosity: { tinyText: "10-11px FACT FILE and NOT REVEALED tags" },
  "purrtent-pending": {
    smallTargets: "part badges and machine tabs under 44px",
    tinyText: "11px part letters and review credit",
    covered: "the pinned zoom panel covers the review's zoom buttons and How to play while open",
  },
  "shedding-season": { smallTargets: "letter tiles under 44px" },
};

/** Games the blind player can't finish (they need a real drag, timing or an exact answer); their reviews need a recipe. */
const NO_BLIND_FINISH: Record<string, string> = {
  catwalk: "a walk is drawn by dragging across tiles",
  "biscuit-beat": "taps must land on the beat",
  "deep-scratch": "answers must be real list entries",
  "price-check": "five priced items take longer than the budget",
  "tip-the-scale": "the answer needs a full weight assignment",
  "shelf-esteem": "the check needs every slot filled",
  "tabby-of-contents": "titles must be placed on cards",
  "shedding-season": "rungs need real words",
  purrojection: "stacks are set by dragging",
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

async function expectGameFriendly(page: Page, where: string, checks: readonly MobileCheck[]) {
  expect.soft(report(await measureDocument(page)), `host: ${where} on ${page.viewportSize()!.width}px`).toEqual([]);
  expect.soft(report(only(await measureDocument(gameFrame(page)), checks)), `game: ${where} on ${page.viewportSize()!.width}px`).toEqual([]);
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

    test("landing, profile, all days, speedrun, legal and a challenge link", async ({ page, request }) => {
      await page.goto("/");
      await expect(page.locator("section.today")).toBeVisible();
      await expectMobileFriendly(page, "landing");
      await page.getByRole("button", { name: /Profile$/ }).tap();
      await expect(page.getByLabel("Display name")).toBeVisible();
      await expectMobileFriendly(page, "profile dialog");

      await page.goto("/games/");
      await expect(page.getByRole("heading", { name: "All days" })).toBeVisible();
      await expectMobileFriendly(page, "all days");

      await page.goto("/speedrun/");
      await expect(page.getByRole("heading", { name: "Speedrun" })).toBeVisible();
      await expectMobileFriendly(page, "speedrun");

      await page.goto("/privacy/");
      await expectMobileFriendly(page, "privacy");

      const first = (await manifest(request, TODAY)).puzzles[0]!;
      const link = encodeLink({
        kind: "challenge",
        player: { id: "94433a6f-5593-4ea0-91b4-d047ced96080", displayName: "River", color: "#ab32ce" },
        scores: [{ puzzleNumber: TODAY, gameId: first.game.id, outcome: "won", tries: 1, maxTries: first.maxTries }],
      });
      await page.goto(`/${link}`);
      await expect(page.getByRole("region", { name: "Social play" })).toContainText("River");
      await expectMobileFriendly(page, "challenge link");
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

    const open = async (page: Page) => {
      await serveAsToday(page, page.request, id);
      await page.goto("/play/?p=1");
      const start = page.frameLocator('iframe[title="Daily puzzle"]').getByRole("button", { name: "Start", exact: true });
      await expect(start).toBeVisible({ timeout: 15_000 });
      return start;
    };
    const atBothSizes = async (page: Page, where: string) => {
      await expectGameFriendly(page, where, checks);
      await page.setViewportSize(PHONES.min.viewport);
      await expectGameFriendly(page, where, checks);
      await page.setViewportSize(PHONES.iphone.viewport);
    };

    test(`${id}: intro and first screen`, async ({ page }) => {
      const start = await open(page);
      await atBothSizes(page, `${id} intro`);
      await start.tap();
      await expect(start).toBeHidden();
      await atBothSizes(page, `${id} play`);
    });

    if (NO_BLIND_FINISH[id]) {
      test.fixme(`${id}: finished review (${NO_BLIND_FINISH[id]})`, () => {});
      continue;
    }
    test(`${id}: finished review`, async ({ page }) => {
      test.setTimeout(150_000);
      const start = await open(page);
      await start.tap();
      const finished = () => results(page).isVisible();
      expect(await finishBlindly(page, gameFrame(page), finished, 200), `${id} never finished`).toBe(true);
      await collapseResults(page);
      await atBothSizes(page, `${id} review`);
    });
  }
});
