import type { Page } from "@playwright/test";
import { dateForPuzzleNumber } from "@purrhaps/core";
import { dayKey, encryptDay } from "../../../scripts/backup-day";
import { withFreeLevel } from "../edge/lock";
import { axeViolations } from "./axe";
import { expect, PREMIUM_BUILD, test } from "./fixtures";
import { DAY_MS, lockSite } from "./lock-site";
import { finished, FROZEN_NOW, TODAY } from "./queue";
import { results } from "./results";
import { saveSpin } from "./spin";

// One free random game a day, against the real lock (apps/web/edge/lock.ts). The picks are
// replaced with games these specs can play, so nothing here depends on (or shows) the real ones.
const FREE = { [TODAY]: "time-warp/l1", [TODAY + 1]: "time-warp/l2" };
const FREE_URL = /\/spin\/\?game=time-warp&level=l1$/;

test.use({ premium: false, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  test.skip(!PREMIUM_BUILD, "Premium is off in this build: random games are open to everyone");
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

const card = (page: Page) => page.getByTestId("random-game");
const gate = (page: Page) => page.locator("[data-premium-gate]:visible");
const frame = 'iframe[title="Random game"]';

/** Leave the day's three finished on this device. */
async function finishDay(page: Page) {
  const { puzzles } = await page.evaluate(async (n) => (await fetch(`/cdn/daily/${n}/manifest.json`)).json(), TODAY);
  const done = Object.fromEntries((puzzles as { slot: number; puzzleId: string; game: { id: string } }[]).map((p) =>
    [p.puzzleId, finished(TODAY, p.slot, p.game.id, { score: 90, ...(p.puzzleId !== p.game.id ? { puzzleId: p.puzzleId } : {}) })]));
  await page.evaluate((json) => localStorage.setItem("dg:v3:results", json), JSON.stringify(done));
}

for (const player of ["guest", "signed-in"] as const) {
  test.describe(player === "guest" ? "a guest" : "a free account", () => {
    test.use({ player });

    test("plays the day's free random game, can reopen it, then is offered unlimited", async ({ page, context }) => {
      const asked: string[] = [];
      await lockSite(context, { free: FREE });
      page.on("request", (r) => {
        if (/\/cdn\/(daily|levels)\/(?!catalog)/.test(r.url())) asked.push(new URL(r.url()).pathname);
      });
      await page.goto("/");
      await expect(card(page)).toContainText("One free a day, the same for everyone.");
      await card(page).tap();
      // The dice land on the day's pick, whatever the reel shows.
      await page.waitForURL(FREE_URL);
      const game = page.frameLocator(frame);
      await game.getByRole("button", { name: "Start" }).tap();
      await game.getByText("Submit order").tap();
      await game.getByText("Submit order").tap();
      const sheet = results(page);
      await expect(sheet.locator(".results-tier")).toBeVisible();
      // It came with today's puzzles: no level was asked for, so it cost the server nothing.
      expect([...new Set(asked)]).toEqual([`/cdn/daily/${TODAY}/manifest.json`]);
      // Streak, stats and the day never hear of it.
      expect(await page.evaluate(() => localStorage.getItem("dg:v3:results"))).toBeNull();

      await sheet.locator(".results-bar").getByRole("button", { name: "Get unlimited random games" }).tap();
      await expect(page.locator("dialog[open]")).toHaveCount(1);
      await expect(gate(page)).toContainText("You've played today's free random game");
      await expect(gate(page)).toContainText("unlimited random games");
      expect(await axeViolations(page, { exclude: ["iframe"] })).toEqual([]);

      // From the home page: the offer, with a way back to the finished game.
      await page.goto("/");
      await expect(card(page)).toContainText("You've played today's free one.");
      await card(page).tap();
      await expect(page.locator("dialog[open]")).toHaveCount(1);
      // It opens at its full height, so centered: not dropped low by growing after it opened.
      const box = (await page.locator("dialog[open]").boundingBox())!;
      expect(Math.abs(box.y - (844 - box.y - box.height))).toBeLessThanOrEqual(2);
      await gate(page).getByRole("link", { name: "See today's free game" }).tap();
      await page.waitForURL(FREE_URL);
      await expect(results(page).locator(".results-tier")).toBeVisible();
      await expect(gate(page)).toHaveCount(0);
    });

    test("gets no other level, by link or straight from the server", async ({ page, context }) => {
      await lockSite(context, { free: FREE });
      await page.goto("/spin/?game=time-warp&level=l2");
      await expect(gate(page)).toContainText("This random game is Premium");
      await expect(page.locator(frame)).toHaveCount(0);
      const status = await page.evaluate(async () => (await fetch("/cdn/levels/time-warp/l2.json")).status);
      expect(status).toBe(401);
    });
  });
}

test.describe("midnight", () => {
  test.use({ player: "guest" });

  test("yesterday's free game locks and a new one takes its place", async ({ page, context }) => {
    const { clock } = await lockSite(context, { free: FREE });
    await page.goto("/spin/?game=time-warp&level=l1");
    await expect(page.locator(frame)).toBeVisible();

    clock.now = new Date(FROZEN_NOW.getTime() + DAY_MS);
    await page.clock.setFixedTime(clock.now);
    await page.goto("/spin/?game=time-warp&level=l1");
    await expect(gate(page)).toBeVisible();
    await expect(page.locator(frame)).toHaveCount(0);
    await page.goto("/");
    await card(page).tap();
    await page.waitForURL(/level=l2$/);
    await expect(page.locator(frame)).toBeVisible();

    // Setting the device's clock back doesn't bring yesterday's back: the server's day decides.
    await page.clock.setFixedTime(FROZEN_NOW);
    await page.evaluate(() => { sessionStorage.clear(); return caches.delete("purrhaps-days"); });
    await page.goto("/spin/?game=time-warp&level=l1");
    await expect(gate(page)).toBeVisible();
    await expect(page.locator(frame)).toHaveCount(0);
  });

  test("a level finished on an earlier day plays from the start when it's the free one again", async ({ page, context }) => {
    await lockSite(context, { free: FREE });
    await page.goto("/");
    await saveSpin(page, "time-warp", "l1", "2026-12-20T12:00:00Z");
    await page.goto("/");
    await expect(card(page)).toContainText("One free a day");
    await page.goto("/spin/?game=time-warp&level=l1");
    await expect(page.frameLocator(frame).getByRole("button", { name: "Start" })).toBeVisible();
    await expect(results(page)).toHaveCount(0);
  });

  test("the free game still opens from the backup when the lock's server is down", async ({ page, context }) => {
    const { clock, bundle } = await lockSite(context, { free: FREE });
    clock.down = true;
    const secret = "an e2e secret that is long enough";
    const day = withFreeLevel(bundle.files[`daily/${TODAY}/manifest.json`]!, bundle.files[bundle.free[TODAY]!]);
    await context.route(`**/cdn/backup/${TODAY}.json`, (route) => route.fulfill({ json: encryptDay(dateForPuzzleNumber(TODAY), day, secret) }));
    await context.route("**/rest/v1/rpc/free_day_key*", (route) => route.fulfill({ json: dayKey(dateForPuzzleNumber(TODAY), secret).toString("base64") }));
    await page.goto("/");
    await card(page).tap();
    await page.waitForURL(FREE_URL);
    await expect(page.locator(frame)).toBeVisible();
  });
});

test.describe("on the finish screen", () => {
  const finale = (page: Page) => page.locator(".day-finale[open]");

  async function openFinale(page: Page) {
    await page.goto("/play/?p=3");
    await results(page).getByRole("button", { name: "See your day" }).tap();
    await expect(finale(page)).toBeVisible();
  }

  test("a free player gets the free game under Share, then the offer, one dialog at a time", async ({ page, context }) => {
    await lockSite(context, { free: FREE });
    await page.goto("/");
    await finishDay(page);
    await openFinale(page);
    const share = finale(page).getByRole("button", { name: "Share day" });
    const play = finale(page).getByRole("button", { name: "Play today's free random game" });
    await expect(play).toBeVisible();
    expect((await play.boundingBox())!.y).toBeGreaterThan((await share.boundingBox())!.y);
    await expect(share).toHaveClass(/primary-button/);
    await expect(play).not.toHaveClass(/primary-button/);
    expect(await axeViolations(page, { exclude: ["iframe"] })).toEqual([]);
    await play.tap();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await page.waitForURL(FREE_URL);

    await saveSpin(page, "time-warp", "l1", FROZEN_NOW.toISOString());
    await openFinale(page);
    await finale(page).getByRole("button", { name: "Get unlimited random games" }).tap();
    await expect(gate(page)).toContainText("You've played today's free random game");
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    // "Not now" goes back to the finish screen; signing in instead isn't interrupted by it.
    await gate(page).getByRole("button", { name: "Not now" }).tap();
    await expect(finale(page)).toBeVisible();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
  });

  test("signing in from the offer keeps the sign-in dialog open", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
    await context.addInitScript(() => {
      if (window === window.top) localStorage.setItem("dg:progress-reset", "2026-12-24T23:30:00Z");
    });
    const page = await context.newPage();
    await page.clock.setFixedTime(FROZEN_NOW);
    await lockSite(context, { free: FREE });
    await page.goto("/");
    await finishDay(page);
    await saveSpin(page, "time-warp", "l1", FROZEN_NOW.toISOString());
    await openFinale(page);
    await finale(page).getByRole("button", { name: "Get unlimited random games" }).tap();
    await gate(page).getByRole("button", { name: "Sign in to get Premium" }).tap();
    await expect(page.locator("dialog[open]").getByLabel(/email/i).first()).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.locator("dialog[open]").getByLabel(/email/i).first()).toBeVisible();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await context.close();
  });

  for (const [width, height] of [[320, 560], [390, 844]] as const) {
    test(`every button is reachable and nothing runs off a ${width}px screen, at normal and large text`, async ({ page, context }) => {
      await page.setViewportSize({ width, height });
      await lockSite(context, { free: FREE });
      await page.goto("/");
      await finishDay(page);
      await openFinale(page);
      const fits = () => finale(page).evaluate((el) => ({ sideways: el.scrollWidth - el.clientWidth, down: el.scrollHeight - el.clientHeight }));
      expect((await fits()).sideways).toBe(0);
      if (height === 844) expect((await fits()).down).toBe(0);
      await page.evaluate(() => {
        const sizes = [...document.querySelectorAll<HTMLElement>(".day-finale *")].map((el) => [el, parseFloat(getComputedStyle(el).fontSize)] as const);
        for (const [el, size] of sizes) el.style.fontSize = `${size * 1.3}px`;
      });
      expect((await fits()).sideways).toBe(0);
      const play = finale(page).getByRole("button", { name: "Play today's free random game" });
      await play.scrollIntoViewIfNeeded();
      // The words stay inside the button.
      expect(await play.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
      await finale(page).getByRole("button", { name: "See puzzle 3" }).scrollIntoViewIfNeeded();
      await expect(finale(page).getByRole("button", { name: "See puzzle 3" })).toBeInViewport();
    });
  }
});

test.describe("with Premium", () => {
  test.use({ premium: true });

  test("the finish screen spins a truly random game, not the day's free one", async ({ page, context }) => {
    await lockSite(context, { free: FREE, is_premium: true });
    await page.goto("/");
    await finishDay(page);
    // Every Time Warp level but l3 is played: a random spin prefers l3, while the free pick is l1.
    await page.route("**/cdn/levels/catalog.json", async (route) => {
      const real = await (await route.fetch()).json();
      await route.fulfill({ json: { ...real, games: real.games.filter((g: { game: { id: string } }) => g.game.id === "time-warp") } });
    });
    await page.evaluate(() => {
      const done = (level: string) => ({ game: "time-warp", level, gameTitle: "Time Warp", outcome: "won", tries: 1, maxTries: 3, completedAt: "2026-12-25T01:00:00Z" });
      localStorage.setItem("dg:spin:v1:results", JSON.stringify({ "time-warp/l1": done("l1"), "time-warp/l2": done("l2") }));
    });
    await page.goto("/play/?p=3");
    await results(page).getByRole("button", { name: "See your day" }).tap();
    await page.locator(".day-finale[open]").getByRole("button", { name: "Spin a random game" }).tap();
    await page.waitForURL(/level=l3$/);
    await expect(page.locator(frame)).toBeVisible();
  });
});
