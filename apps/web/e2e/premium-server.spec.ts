import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BrowserContext } from "@playwright/test";
import { type DailyManifest, dateForPuzzleNumber } from "@purrhaps/core";
import { handleLocked, type LockedBundle } from "../edge/lock";
import { dayKey, encryptDay } from "../../../scripts/backup-day";
import { expect, PREMIUM_BUILD, test } from "./fixtures";
import { FROZEN_NOW, TODAY } from "./queue";

// The site against the real lock (apps/web/edge/lock.ts), run in place of the
// local server's open copy, for someone without Premium. Its rules are covered
// by edge/lock.test.ts; this is what the pages do with its answers.
test.use({ player: "guest" });

test.beforeEach(() => {
  test.skip(!PREMIUM_BUILD, "Premium locks are off in this build");
});

const DAY_MS = 86_400_000;

/**
 * Put the lock in front of every puzzle request. `clock.now` is the server's
 * time. `clock.down`: out of quota, Cloudflare skips the Function and serves
 * the export's own file.
 */
async function lockSite(context: BrowserContext, finishedElsewhere = false) {
  const bundle = JSON.parse(readFileSync(new URL("../edge/generated/locked.json", import.meta.url), "utf8")) as LockedBundle;
  const clock = { now: FROZEN_NOW, down: false };
  await context.route(/\/cdn\/(daily|levels)\/(?!catalog\.json)/, async (route) => {
    if (clock.down) return route.fulfill({ path: fileURLToPath(new URL(`../out${new URL(route.request().url()).pathname}`, import.meta.url)) });
    const res = await handleLocked(new Request(route.request().url(), { headers: await route.request().allHeaders() }), {
      ...bundle,
      now: () => clock.now,
      asset: async () => new Response(null, { status: 404 }),
      fetch: async (url) => Response.json(finishedElsewhere && String(url).endsWith("/can_open_day")),
    });
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  return { clock, bundle };
}

const game = 'iframe[title="Daily puzzle"]';

test("a day started here reopens later without Premium; one never opened doesn't", async ({ page, context }) => {
  const { clock } = await lockSite(context);
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.goto("/play/");
  await expect(page.locator(game)).toBeVisible();
  // One move, so the game saves its board (day #1 opens with Time Warp).
  const board = page.frameLocator(game);
  await board.getByRole("button", { name: "Start" }).click();
  await board.getByRole("group", { name: /^1 of 8/ }).press("ArrowDown");
  const id = await page.locator("main[data-puzzle-id]").getAttribute("data-puzzle-id");
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), `dg:v3:state:${id}`)).not.toBeNull();

  clock.now = new Date(FROZEN_NOW.getTime() + 2 * DAY_MS);
  await page.clock.setFixedTime(clock.now);
  await page.goto(`/play/?n=${TODAY}`);
  await expect(page.locator(game)).toBeVisible();

  await page.goto(`/play/?n=${TODAY + 1}`);
  await expect(page.locator("[data-premium-gate]:visible")).toBeVisible();
  await expect(page.locator(game)).toHaveCount(0);

  // Turning the device's clock back doesn't bring it back: the server's day decides.
  await page.clock.setFixedTime(new Date(FROZEN_NOW.getTime() + DAY_MS));
  await page.goto("/play/");
  await expect(page.locator("[data-premium-gate]:visible")).toBeVisible();
  await expect(page.locator(game)).toHaveCount(0);
});

test("signing in at the Premium sheet opens a day finished on another device, without paying", async ({ page, context }) => {
  const { clock, bundle } = await lockSite(context, true);
  const { puzzles } = JSON.parse(bundle.files[`daily/${TODAY}/manifest.json`]!) as DailyManifest;
  const [first] = puzzles;
  clock.now = new Date(FROZEN_NOW.getTime() + DAY_MS);
  await page.clock.setFixedTime(clock.now);
  await page.goto(`/play/?n=${TODAY}`);
  const gate = page.locator("[data-premium-gate]:visible");
  await expect(gate).toBeVisible();

  const user = { id: "e2e-player", email: "player@example.com", aud: "authenticated", role: "authenticated" };
  await context.route("**/rest/v1/**", (route) => route.fulfill({ json: [] }));
  await context.route("**/rest/v1/results*", (route) => route.fulfill({
    json: [{
      puzzle_id: first!.puzzleId, game_id: first!.game.id, puzzle_number: TODAY, slot: 1, game_title: first!.title, outcome: "won",
      tries: 1, max_tries: first!.maxTries, share_body: "x", score_label: "Score 90", score: 90, perfect: false, completed_at: FROZEN_NOW.toISOString(),
    }],
  }));
  await context.route("**/rest/v1/rpc/premium_status*", (route) => route.fulfill({ json: { premium: false } }));
  await context.route("**/rest/v1/rpc/is_dev*", (route) => route.fulfill({ json: false }));
  await context.route("**/auth/v1/otp*", (route) => route.fulfill({ json: {} }));
  await context.route("**/auth/v1/verify*", (route) =>
    route.fulfill({ json: { access_token: "e2e", refresh_token: "e2e", token_type: "bearer", expires_in: 31_536_000, user } }));
  await gate.getByRole("button", { name: "Sign in to get Premium" }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel(/email/i).fill(user.email);
  await dialog.getByLabel(/email/i).press("Enter");
  await dialog.getByLabel(/code/i).fill("123456"); // all at once, like a paste: it submits itself
  // Puzzle 1 is done, so the day opens on puzzle 2.
  await expect(page.locator("main[data-slot]")).toHaveAttribute("data-slot", /[12]/);
  await expect(page.locator("[data-premium-gate]:visible")).toHaveCount(0);
});

test("today still opens from its backup when the lock's server is down", async ({ page, context }) => {
  const { clock, bundle } = await lockSite(context);
  clock.down = true;
  const secret = "an e2e secret that is long enough";
  await context.route(`**/cdn/backup/${TODAY}.json`, (route) =>
    route.fulfill({ json: encryptDay(dateForPuzzleNumber(TODAY), bundle.files[`daily/${TODAY}/manifest.json`]!, secret) }));
  await context.route("**/rest/v1/rpc/free_day_key*", (route) => route.fulfill({ json: dayKey(dateForPuzzleNumber(TODAY), secret).toString("base64") }));
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.goto("/play/");
  await expect(page.locator(game)).toBeVisible();
});
