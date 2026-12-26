import type { Locator, Page } from "@playwright/test";
import { axeViolations } from "./axe";
import { ACCOUNTS_BUILD, expect, test } from "./fixtures";
import { FROZEN_NOW, finished, manifest, seedResults, serveAsToday, TODAY } from "./queue";
import { results } from "./results";
import { spinOnly } from "./spin";

/**
 * WCAG 2.2 AA for the host: every page and every dialog, on a phone. Game
 * frames are left out here (each game's own checks cover what's inside them),
 * except for the shared how-to-play intro every game opens with.
 */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const HOST = { exclude: ["iframe"] };

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

/** The page's content has arrived (nothing still loading or counting up). */
async function ready(page: Page) {
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  await expect(page.locator(".game-loading")).toHaveCount(0);
}

test("every page passes axe: home, today's play, a locked puzzle, all days, legal and sign-in pages", async ({ page }) => {
  for (const path of ["/", "/play/?p=1", "/play/?p=3", "/games/", "/how-to-play/", "/privacy/", "/terms/", "/auth/callback/"]) {
    await page.goto(path);
    await ready(page);
    expect(await axeViolations(page, HOST), path).toEqual([]);
  }
  // One page heading everywhere, and the home page's is its wordmark.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /^Purrhaps/ })).toBeVisible();
});

test("a finished day passes axe on the home page and the day list", async ({ page, request }) => {
  await page.goto("/");
  const day = await manifest(request, TODAY);
  await seedResults(page, day.puzzles.map((p, i) => finished(TODAY, p.slot, p.game.id, i === 1 ? { outcome: "lost", score: 0 } : { score: 90 - i * 10 })));
  await ready(page);
  expect(await axeViolations(page, HOST)).toEqual([]);
  // A finished puzzle's link is named by what it shows, so voice control can say it.
  const first = page.locator("section.today a.day-row").first();
  await expect(first).toHaveAccessibleName(new RegExp(`^Puzzle 1: ${day.puzzles[0]!.title}`));
  expect(await first.getAttribute("aria-label")).toBeNull();
  await page.goto("/games/");
  await ready(page);
  expect(await axeViolations(page, HOST)).toEqual([]);
});

/** Open a dialog from `opener` by keyboard, check it, then close it with `close` and expect focus back on the opener. */
async function dialogRoundTrip(page: Page, opener: Locator, name: string | RegExp, close: (dialog: Locator) => Promise<void>, game?: Locator) {
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name });
  await expect(dialog).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  // Focus starts inside the dialog, and Tab never reaches the page behind it (past the last
  // control a native modal lets focus go to the browser's own toolbar, then back).
  await expect.poll(() => dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((d) => d.contains(document.activeElement) || document.activeElement === document.body)).toBe(true);
  }
  expect(await axeViolations(page, { include: ["dialog[open]"] })).toEqual([]);
  await close(dialog);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  // Back on the button that opened it, or (mid-puzzle) on the game, so play carries on from the keyboard.
  const back = [opener, ...(game ? [game] : [])];
  await expect.poll(async () => (await Promise.all(back.map((el) => el.evaluate((e) => e === document.activeElement)))).some(Boolean)).toBe(true);
}

const escape = (page: Page) => () => page.keyboard.press("Escape");
const closeButton = (dialog: Locator) => dialog.getByRole("button", { name: "Close" }).click();

test("dialogs trap focus, pass axe, and give focus back to their button on Escape or Close", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await dialogRoundTrip(page, page.getByRole("button", { name: /Open Profile$/ }), "Your profile", escape(page));
  await dialogRoundTrip(page, page.getByRole("button", { name: /Open Profile$/ }), "Your profile", closeButton);

  // The profile's name field says why it's invalid.
  await page.getByRole("button", { name: /Open Profile$/ }).click();
  const name = page.getByLabel("Display name");
  await name.fill(" ");
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription("Enter a name with 1 to 24 visible characters.");
  await page.keyboard.press("Escape");

  await page.goto("/play/?p=1");
  await ready(page);
  const frame = page.locator('iframe[title="Daily puzzle"]');
  await dialogRoundTrip(page, page.getByRole("button", { name: "How to play" }), /^How to play/, escape(page), frame);
  await dialogRoundTrip(page, page.getByRole("button", { name: "Statistics" }), "Statistics", closeButton, frame);
});

test("the Random game dialog passes axe while it spins", async ({ page, request }) => {
  await spinOnly(page, request, "time-warp");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await ready(page);
  await page.getByRole("button", { name: /^Random game/ }).click();
  await expect(page.getByRole("dialog", { name: "Random game" })).toBeVisible();
  // The faded names rolling past are decoration, hidden from screen readers until the reel lands.
  await expect(page.locator(".spin-reel")).toHaveAttribute("aria-hidden", "true");
  expect(await axeViolations(page, { include: ["dialog[open]"], exclude: [".spin-reel"] })).toEqual([]);
});

test("results: the sheet, its feedback panel and its collapsed bar pass axe, and focus reads the tier and score", async ({ page, request, context }) => {
  await context.route("https://github.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>GitHub stub</title>" }));
  await serveAsToday(page, request, "time-warp");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: "Start" }).click();
  // Time Warp takes two submissions; the dealt order is never right.
  await game.getByText("Submit order").click();
  await game.getByText("Submit order").click();

  const sheet = results(page);
  await expect(sheet).toBeFocused();
  await expect(sheet).toHaveAccessibleDescription(/^Knocked off /);
  await expect(sheet.getByRole("heading", { level: 2, name: "Results" })).toBeAttached();
  expect(await axeViolations(page, HOST)).toEqual([]);

  // Playtest feedback shows wherever Supabase is configured (FEEDBACK_ENABLED).
  if (ACCOUNTS_BUILD) {
    await sheet.getByRole("button", { name: "Something off? Tell us" }).click();
    await expect(sheet.getByRole("region", { name: "Playtest feedback" })).toBeVisible();
    expect(await axeViolations(page, HOST)).toEqual([]);
  }

  await sheet.focus();
  await page.keyboard.press("Escape");
  await expect(sheet.getByRole("button", { name: /^Show results/ })).toBeFocused();
  expect(await axeViolations(page, HOST)).toEqual([]);
});

test("sharing a finished day says what happened to screen readers", async ({ page, request, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  const day = await manifest(request, TODAY);
  await seedResults(page, day.puzzles.map((p) => finished(TODAY, p.slot, p.game.id, { score: 80 })));
  await ready(page);
  // No Web Share: the score is copied.
  await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined }));
  const status = page.locator("section.today .today-share").getByRole("status");
  await expect(status).toHaveText("");
  await page.getByRole("button", { name: "Share score" }).click();
  await expect(status).toHaveText("Score copied");
});

test("keyboard focus shows an ink ring on host controls", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const play = page.locator("section.today a.primary-button");
  await play.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(play).toBeFocused();
  await expect(play).toHaveCSS("outline-style", "solid");
  await expect(play).toHaveCSS("outline-color", "rgb(0, 0, 0)");
});

test("the how-to-play intro is a modal: the game behind it is out of reach, and Escape closes it", async ({ page, request }) => {
  await serveAsToday(page, request, "time-warp");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  const intro = game.getByRole("dialog", { name: /^How to play/ });
  await expect(intro).toBeVisible();
  await expect(game.getByRole("button", { name: "Start" })).toBeFocused();
  expect(await axeViolations(page, { include: ['iframe[title="Daily puzzle"]'] })).toEqual([]);
  // Everything else in the game is inert while the intro is open.
  const outside = await game.locator("body").evaluate((body) =>
    [...body.children].filter((el) => !el.matches(".kit-intro")).every((el) => (el as HTMLElement).inert),
  );
  expect(outside).toBe(true);
  await game.getByRole("button", { name: "Start" }).press("Escape");
  await expect(intro).toHaveCount(0);
  expect(await game.locator("body").evaluate((body) => [...body.children].some((el) => (el as HTMLElement).inert))).toBe(false);
});
