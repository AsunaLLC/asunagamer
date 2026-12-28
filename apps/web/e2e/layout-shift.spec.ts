import { catalogPath, manifestPath } from "@purrhaps/core";
import { type Page } from "@playwright/test";
import { expect, PREMIUM_BUILD, test } from "./fixtures";
import { FROZEN_NOW, finished, manifest, serveAsToday, TODAY } from "./queue";
import { results } from "./results";
import { playedFreeGame, spinOnly } from "./spin";

/**
 * Cumulative Layout Shift stays at or under 0.01 on every page (a tenth of
 * Chrome's "good" 0.1), in the host and inside the game frame. Today's manifest and the font are held
 * back a little so the loading state and the font swap really happen.
 */

interface Shift {
  doc: string;
  at: number;
  value: number;
  input: boolean;
  sources: string[];
}

const LIMIT = 0.01;

async function record(page: Page): Promise<Shift[]> {
  const shifts: Shift[] = [];
  await page.exposeBinding("__ppShift", (_source, shift: Shift) => {
    shifts.push(shift);
  });
  await page.addInitScript(() => {
    if (location.href === "about:blank") return;
    const doc = (window.top === window ? "host " : "game ") + location.pathname;
    const name = (node: Node | null) => {
      const el = node instanceof Element ? node : node?.parentElement;
      return el ? `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} "${(el.textContent ?? "").trim().slice(0, 30)}"` : "(gone)";
    };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean; sources?: { node: Node | null }[] })[]) {
        const send = (window as unknown as { __ppShift?: (s: Shift) => void }).__ppShift;
        send?.({
          doc,
          at: performance.timeOrigin + e.startTime,
          value: e.value,
          input: e.hadRecentInput,
          sources: (e.sources ?? []).map((s) => name(s.node)),
        });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  return shifts;
}

/** Hold back today's manifest, the catalog and the font, so the page paints its loading state first. */
async function slowLoad(page: Page) {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  await page.route(`**/cdn/${manifestPath(TODAY)}`, async (route) => {
    await wait(600);
    await route.fallback();
  });
  await page.route(`**/cdn/${catalogPath()}`, async (route) => {
    await wait(400);
    await route.fallback();
  });
  await page.route("**/*.woff2", async (route) => {
    await wait(300);
    await route.fallback();
  });
}

/** Wait until nothing has moved for a second. */
async function settle(page: Page, shifts: Shift[]) {
  await page.waitForLoadState("networkidle");
  let count = -1;
  while (count !== shifts.length) {
    count = shifts.length;
    await page.waitForTimeout(1000);
  }
}

/** Chrome's CLS: the worst burst (gaps under 1 s, at most 5 s) of shifts not caused by input. */
function cls(shifts: Shift[]): number {
  let best = 0;
  let sum = 0;
  let first = 0;
  let last = 0;
  for (const s of shifts.filter((x) => !x.input).sort((a, b) => a.at - b.at)) {
    if (sum > 0 && s.at - last < 1000 && s.at - first < 5000) sum += s.value;
    else {
      sum = s.value;
      first = s.at;
    }
    last = s.at;
    best = Math.max(best, sum);
  }
  return best;
}

/** Every document's CLS under the limit; the shifts are in the message when not. */
function expectStable(shifts: Shift[], step: string) {
  for (const doc of new Set(shifts.map((s) => s.doc))) {
    const mine = shifts.filter((s) => s.doc === doc);
    const detail = mine.filter((s) => !s.input).map((s) => `${s.value.toFixed(3)} ${s.sources.join(" | ")}`).join("\n");
    expect(cls(mine), `${step} [${doc}]\n${detail}`).toBeLessThan(LIMIT);
  }
}

for (const viewport of [{ width: 320, height: 560 }, { width: 390, height: 844 }]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test.beforeEach(async ({ page }) => {
      await page.clock.setFixedTime(FROZEN_NOW);
    });

    test("Mewtex's idle loop causes zero layout shift in the intro and results", async ({ page, request }) => {
      const shifts = await record(page);
      await serveAsToday(page, request, "time-warp");
      await page.goto("/play/?p=1");
      const game = page.frameLocator('iframe[title="Daily puzzle"]');
      const start = game.getByRole("button", { name: "Start" });
      await start.waitFor();
      for (const step of ["intro", "results"]) {
        if (step === "results") {
          await start.tap();
          // Time Warp takes two submissions; the dealt order is never right.
          await game.getByText("Submit order").tap();
          await game.getByText("Submit order").tap();
          await expect(results(page)).toBeVisible();
        }
        await settle(page, shifts);
        shifts.length = 0;
        // Observe a full cycle of the longest animation (the ear twitch).
        await page.waitForTimeout(7100);
        expect(cls(shifts), step).toBe(0);
      }
    });

    test("the landing page and the day list don't jump while they load", async ({ page }) => {
      const shifts = await record(page);
      await slowLoad(page);
      await page.goto("/");
      await expect(page.locator(".today a.primary-button")).toBeVisible();
      await settle(page, shifts);
      expectStable(shifts, "landing");

      shifts.length = 0;
      await page.goto("/games/");
      await expect(page.locator(".game-row").first()).toBeVisible();
      await settle(page, shifts);
      expectStable(shifts, "/games/");
    });

    test("the landing page doesn't jump mid-day or all done, with its meter and Spin button", async ({ page, request }) => {
      const shifts = await record(page);
      const today = await manifest(request, TODAY);
      for (const done of [1, today.puzzles.length]) {
        const seeded = today.puzzles.slice(0, done).map((p, i) =>
          finished(TODAY, i + 1, p.game.id, { puzzleId: p.puzzleId, maxTries: p.maxTries, tries: 1, score: 90, scoreLabel: `Solved in 1/${p.maxTries}` }),
        );
        await page.goto("/");
        await page.evaluate((json) => localStorage.setItem("dg:v3:results", json), JSON.stringify(Object.fromEntries(seeded.map((r) => [r.puzzleId, r]))));
        await slowLoad(page);
        shifts.length = 0;
        await page.reload();
        await expect(page.locator(done === today.puzzles.length ? ".spin-next-button" : ".today .day-play")).toBeVisible();
        await settle(page, shifts);
        expectStable(shifts, done === today.puzzles.length ? "landing, all done" : "landing, mid-day");
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    });

    // The words for a free player arrive only once Premium has been checked, here slowly.
    for (const player of ["guest", "signed-in"] as const) {
      test.describe(player === "guest" ? "a guest" : "a free account", () => {
        test.use({ player, premium: false });

        test("the random game's words settle without moving the page: unplayed, played and all done", async ({ page, request }) => {
          test.skip(!PREMIUM_BUILD, "Premium is off in this build");
          const shifts = await record(page);
          await page.context().route("**/rest/v1/rpc/premium_status*", async (route) => {
            await new Promise((r) => setTimeout(r, 1200));
            await route.fulfill({ json: { premium: false } });
          });
          const today = (await manifest(request, TODAY)).puzzles;
          const done = Object.fromEntries(today.map((p) => [p.puzzleId, finished(TODAY, p.slot, p.game.id, { puzzleId: p.puzzleId, score: 90 })]));
          const button = page.getByTestId("random-game");
          await page.goto("/");
          for (const [state, words] of [["unplayed", /One free a day/], ["played", /You've played today's free one/], ["all done", /Get unlimited random games/]] as const) {
            if (state === "played") await playedFreeGame(page, request);
            if (state === "all done") await page.evaluate((json) => localStorage.setItem("dg:v3:results", json), JSON.stringify(done));
            await slowLoad(page);
            shifts.length = 0;
            await page.reload();
            await expect(button).toBeVisible();
            const before = (await button.boundingBox())!;
            await expect(button.getByText(words)).toBeVisible();
            await settle(page, shifts);
            expectStable(shifts, state);
            expect((await button.boundingBox())!.height, `${state}: the button's height`).toBe(before.height);
            await page.unrouteAll({ behavior: "ignoreErrors" });
          }
        });
      });
    }

    test("the profile dialog holds still as the avatar, name and units change", async ({ page }) => {
      const shifts = await record(page);
      await page.goto("/");
      await page.getByRole("button", { name: /Profile$/ }).tap();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByLabel("Display name")).toBeVisible();
      await settle(page, shifts);
      expectStable(shifts, "profile dialog opens");
      // Changes the player makes are exempt for half a second (as in Chrome); after that nothing may keep moving.
      shifts.length = 0;
      await dialog.locator('.avatar-picker input[type="radio"]').nth(2).check();
      await dialog.getByLabel("Display name").fill("Biscuit");
      await dialog.getByRole("button", { name: "Imperial" }).tap();
      await settle(page, shifts);
      expectStable(shifts, "profile edits");
    });

    test("the spinner lands and its level plays to its results without jumping", async ({ page, request }) => {
      const shifts = await record(page);
      await spinOnly(page, request, "time-warp");
      await page.goto("/");
      await expect(page.locator(".today a.primary-button")).toBeVisible();
      await settle(page, shifts);
      shifts.length = 0;
      await page.getByRole("button", { name: /^Random game/ }).tap();
      await expect(page.getByTestId("spin-reel")).toHaveAttribute("data-landed", "true", { timeout: 5000 });
      expectStable(shifts, "spinner");

      await page.waitForURL(/\/spin\//);
      shifts.length = 0;
      const game = page.frameLocator('iframe[title="Random game"]');
      await game.getByRole("button", { name: "Start" }).tap();
      // Time Warp takes two submissions; the dealt order is never right.
      await game.getByText("Submit order").tap();
      await game.getByText("Submit order").tap();
      await expect(results(page)).toBeVisible();
      await settle(page, shifts);
      expectStable(shifts, "spin level and results");
    });

    test("a game opens, plays to its results and reopens without jumping", async ({ page, request }) => {
      const shifts = await record(page);
      await serveAsToday(page, request, "time-warp");
      await slowLoad(page);
      await page.goto("/play/?p=1");
      const game = page.frameLocator('iframe[title="Daily puzzle"]');
      await game.getByRole("button", { name: "Start" }).tap();
      await settle(page, shifts);
      expectStable(shifts, "loading and Start");

      shifts.length = 0;
      // Time Warp takes two submissions; the dealt order is never right.
      await game.getByText("Submit order").tap();
      await game.getByText("Submit order").tap();
      await expect(results(page)).toBeVisible();
      await settle(page, shifts);
      expectStable(shifts, "results");

      shifts.length = 0;
      await page.reload();
      await expect(results(page)).toBeVisible();
      await settle(page, shifts);
      expectStable(shifts, "reopen");
    });

    test("Sell the Mews plays its chapters and grows its story list without jumping", async ({ page, request }) => {
      const shifts = await record(page);
      await serveAsToday(page, request, "sell-the-mews");
      await page.goto("/play/?p=1");
      const game = page.frameLocator('iframe[title="Daily puzzle"]');
      await game.getByRole("button", { name: "Start" }).tap();
      await settle(page, shifts);
      shifts.length = 0;
      await game.locator(".headline").first().tap();
      await game.getByRole("button", { name: "Play chapter", exact: true }).tap();
      await settle(page, shifts);
      expectStable(shifts, "a played chapter");

      shifts.length = 0;
      await game.getByRole("button", { name: "Play chapter", exact: true }).tap();
      await game.getByRole("button", { name: "Play the last chapter" }).tap();
      await expect(results(page)).toBeVisible();
      await settle(page, shifts);
      expectStable(shifts, "results");
    });
  });
}
