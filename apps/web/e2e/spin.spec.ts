import { ACCOUNTS_BUILD, expect, test } from "./fixtures";
import { FROZEN_NOW, finished, manifest, seedResults, TODAY } from "./queue";
import { results } from "./results";
import { sharedText } from "./share";
import { spinOnly } from "./spin";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

test("Random game spins to a level, plays it apart from the daily, and offers Spin again and a home link", async ({ page, request }) => {
  const catalog = await spinOnly(page, request, "time-warp");
  const levels = catalog.games[0]!.levels.map((l) => l.id);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");

  // The spinner cycles game names in one dialog, then lands and opens the level.
  await page.getByRole("button", { name: /^Random game/ }).tap();
  const dialog = page.getByRole("dialog", { name: "Random game" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("status")).toHaveText("Picking a game…");
  const walker = dialog.locator(".spin-walker");
  await expect.poll(() => walker.evaluate((el) => el.getAnimations().map((a) => (a as CSSAnimation).animationName))).toContain("reel-walk");
  const handoff = await walker.evaluate(async (el) => {
    const frame = () => ({ x: el.getBoundingClientRect().x, pose: getComputedStyle(el).backgroundPosition });
    const spin = el.closest(".spin");
    let last = frame();
    const start = last.x;
    while (spin?.matches('[data-phase="spinning"]')) {
      last = frame();
      await new Promise(requestAnimationFrame);
    }
    return { start, last, rest: frame() };
  });
  expect(handoff.start).toBeGreaterThan(handoff.last.x);
  expect(handoff.last).toEqual(handoff.rest);
  await expect(dialog.getByTestId("spin-reel")).toHaveAttribute("data-landed", "true", { timeout: 5000 });
  expect(await walker.evaluate((el) => el.getAnimations().length)).toBe(0);
  // It opens by itself: no Play button, and no level number to puzzle over.
  await expect(dialog.getByRole("status")).toHaveText("Time Warp. Opening it now…");
  await expect(dialog.getByText("Play", { exact: true })).toHaveCount(0);
  await expect(dialog).not.toContainText("Level");
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.waitForURL(/\/spin\/\?game=time-warp&level=l[1-3]$/);
  const first = new URL(page.url()).searchParams.get("level")!;
  expect(levels).toContain(first);

  const main = page.locator("main[data-mode=spin]");
  await expect(main).toHaveAttribute("data-spin-level", first);
  await expect(page.locator(".puzzle-meta")).toHaveText(`Time Warp · Level ${levels.indexOf(first) + 1}`);

  // Play it to the end: the bar shows tier and score, with Spin again as its one action.
  const game = page.frameLocator('iframe[title="Random game"]');
  await game.getByRole("button", { name: "Start" }).tap();
  // Time Warp takes two submissions; the dealt order is never right.
  await game.getByText("Submit order").tap();
  await game.getByText("Submit order").tap();
  const sheet = results(page);
  await expect(sheet.locator(".results-tier")).toHaveText(/Knocked off|Cleared|Good|Great|Purrfect/);
  await expect(sheet.locator(".results-bar").getByRole("button", { name: "Spin again" })).toBeVisible();
  await expect(sheet.getByText(/^Next/)).toHaveCount(0);
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);

  // Kept apart from daily results: no streak, stats or day progress.
  const stored = await page.evaluate(() => ({
    daily: localStorage.getItem("dg:v3:results"),
    spin: Object.keys(JSON.parse(localStorage.getItem("dg:spin:v1:results") ?? "{}")),
    count: JSON.parse(localStorage.getItem("dg:spin:v1:count") ?? "null"),
  }));
  expect(stored.daily === null || !stored.daily.includes("time-warp")).toBe(true);
  expect(stored.spin).toEqual([`time-warp/${first}`]);
  expect(stored.count).toEqual({ day: TODAY, count: 1 });

  // The share is the day's style: tier, title and score, and links home, never to the level.
  const text = (await sharedText(page, "Share score"))!;
  expect(text).toMatch(/^Purrhaps random game\n(🟪|🟩|🟧|🟨|❌) Time Warp · /);
  expect(text.trim().split("\n").at(-1)).toBe(new URL("/", page.url()).href);
  expect(text).not.toMatch(/spin\/|level|\?/);

  // Spin again prefers a level not played yet.
  await sheet.locator(".results-bar").getByRole("button", { name: "Spin again" }).tap();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.waitForURL((url) => url.pathname.endsWith("/spin/") && url.searchParams.get("level") !== first);
  await expect(page.locator("main[data-mode=spin]")).toHaveAttribute("data-spin-game", "time-warp");

  // The landing page still shows today's first puzzle unplayed.
  await page.goto("/");
  await expect(page.locator(".today a.primary-button")).toHaveText("Play");
});

test("with reduced motion the spinner lands at once; a bad level link offers another spin", async ({ page, request }) => {
  await spinOnly(page, request, "time-warp");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: /^Random game/ }).tap();
  await expect(page.getByTestId("spin-reel")).toHaveAttribute("data-landed", "true", { timeout: 1500 });
  await expect(page.getByTestId("spin-reel")).toHaveText("Time Warp");
  expect(await page.locator(".spin-walker").evaluate((el) => el.getAnimations().length)).toBe(0);
  await page.waitForURL(/\/spin\/\?game=time-warp&level=l[1-3]$/);

  await page.goto("/spin/?game=time-warp&level=l999");
  await expect(page.getByText("That level doesn't exist. Spin for another one.")).toBeVisible();
  await page.getByRole("button", { name: "Random game" }).tap();
  await page.waitForURL(/\/spin\/\?game=time-warp&level=l[1-3]$/);
});

test("a finished spin offers the same feedback control, sent against the game and its level, not a day", async ({ page, request, context }) => {
  test.skip(!ACCOUNTS_BUILD, "Playtest feedback needs Supabase (FEEDBACK_ENABLED)");
  await spinOnly(page, request, "time-warp");
  const rows: Record<string, unknown>[] = [];
  await context.route("**/rest/v1/feedback*", (route) => {
    rows.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({ status: 201, body: "" });
  });
  await page.goto("/spin/?game=time-warp&level=l2");
  const game = page.frameLocator('iframe[title="Random game"]');
  await game.getByRole("button", { name: "Start" }).tap();
  // Time Warp takes two submissions; the dealt order is never right.
  await game.getByText("Submit order").tap();
  await game.getByText("Submit order").tap();

  const sheet = results(page);
  const toggle = sheet.getByRole("button", { name: "Something off? Tell us" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(sheet.getByRole("region", { name: "Playtest feedback" })).toHaveCount(0);
  await toggle.tap();
  const panel = sheet.getByRole("region", { name: "Playtest feedback" });
  await expect(panel.getByRole("heading", { name: "What's off with Time Warp?" })).toBeVisible();
  await panel.getByRole("checkbox", { name: "Too hard" }).check();
  await expect(page.locator("dialog[open]")).toHaveCount(0);

  await panel.getByRole("button", { name: "Send", exact: true }).tap();
  await expect(panel.getByRole("status")).toContainText("Thanks, we read every one.");
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ game_id: "time-warp", puzzle_id: "time-warp/l2", problems: ["too-hard"], verdict: "fix", comment: null });

  // Kept apart from daily feedback, and still sent after a reload.
  expect(Object.keys(await page.evaluate(() => JSON.parse(localStorage.getItem("dg:v2:playtest") ?? "{}")))).toEqual(["spin:time-warp/l2"]);
  await page.reload();
  await expect(results(page)).toContainText("Sent Dec");
  await results(page).getByRole("button", { name: "Something off? Tell us" }).tap();
  await expect(results(page).getByRole("checkbox", { name: "Too hard" })).toBeChecked();
  await expect(results(page).getByRole("button", { name: "Sent", exact: true })).toBeDisabled();
});

test("once today's three are done, a random game is the next action right after Share", async ({ page, request }) => {
  await spinOnly(page, request, "time-warp");
  await page.goto("/");
  // Mid-day it stays the quiet card below today's puzzles.
  const today = page.locator("section.today");
  await expect(page.locator("button.spin-banner")).toBeVisible();
  await expect(today.getByRole("button", { name: "Spin a random game" })).toHaveCount(0);

  const puzzles = (await manifest(request, TODAY)).puzzles;
  await seedResults(page, puzzles.map((p) => finished(TODAY, p.slot, p.game.id, { puzzleId: p.puzzleId })));
  await expect(today.getByRole("heading", { name: "All done for today" })).toBeVisible();
  const spin = today.getByRole("button", { name: "Spin a random game" });
  await expect(spin).toBeVisible();
  await expect(page.locator("button.spin-banner")).toHaveCount(0);
  // Directly under Share, full width of the card.
  const share = await today.getByRole("button", { name: "Share score" }).boundingBox();
  const next = await spin.boundingBox();
  expect(next!.y).toBeGreaterThan(share!.y + share!.height);
  expect(next!.width).toBeGreaterThan(share!.width);
  await spin.tap();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.waitForURL(/\/spin\/\?game=time-warp&level=l[1-3]$/);
});
