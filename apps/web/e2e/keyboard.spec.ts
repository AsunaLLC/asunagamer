import type { FrameLocator, Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import { aboveKeyboard, fakeKeyboard, openKeyboard, openKeyboardOver } from "./keyboard";
import { FROZEN_NOW, serveAsToday } from "./queue";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  await fakeKeyboard(page);
});

test("a game's text field and its button scroll above the phone keyboard", async ({ page, request }) => {
  await page.addInitScript(() => {
    if (window === window.top) localStorage.setItem("dg:v2:units", "metric");
  });
  await serveAsToday(page, request, "fat-cat");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: "Start" }).tap();
  const to = game.getByRole("textbox", { name: /^To/ });
  const check = game.getByRole("button", { name: "Check range", exact: true });
  await to.tap();
  await expect(to).toBeFocused();
  const before = await page.evaluate(() => window.scrollY);

  // The keyboard covers the field: the page scrolls just far enough to show it and its button.
  const bottom = await openKeyboardOver(page, to, 300);
  await aboveKeyboard(page, bottom, to, check);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before);

  // The room made below the page for the keyboard goes with it.
  const room = () => page.evaluate(() => document.documentElement.style.getPropertyValue("--pp-keyboard-inset"));
  expect(await room()).not.toBe("");
  await page.evaluate(() => (window as unknown as { keyboard(px: number): void }).keyboard(0));
  expect(await room()).toBe("");
});

test("a host field in a dialog scrolls above the phone keyboard, even at the end of a short page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Open Profile$/ }).click();
  const name = page.getByLabel("Display name");
  await name.tap();
  await expect(name).toBeFocused();
  const bottom = await openKeyboardOver(page, name, 120);
  await aboveKeyboard(page, bottom, name);
});

test("with no keyboard open, focusing a field never scrolls the page", async ({ page, request }) => {
  await serveAsToday(page, request, "fat-cat");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: "Start" }).tap();
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => window.scrollY);
  await game.getByRole("textbox", { name: /^To/ }).focus();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});

/**
 * Every game with text entry, with a phone keyboard covering 300px of a
 * 390×844 screen: the field, its button and the context the game marks
 * (`data-keyboard-context`: the clue, the question, the last guesses) all fit
 * in what is left, and the layout changes only with the player's own taps.
 */
const KEYBOARD_GAMES: {
  id: string;
  field: RegExp;
  role?: "combobox";
  action: RegExp;
  /** Plain text to tap to put the keyboard away. */
  away: string;
  /** Get to a mid-game state first, as a player would. */
  setup?(game: FrameLocator): Promise<void>;
}[] = [
  { id: "common-thread", field: /^Your guess/, action: /^Guess$/, away: ".tries-left" },
  {
    id: "curiosity",
    field: /Who is in the file/,
    role: "combobox",
    action: /^Guess$/,
    away: ".lives-count",
    async setup(game) {
      await game.getByRole("button", { name: /^Reveal Occupation/ }).tap();
      await game.getByRole("button", { name: /^Reveal Died/ }).tap();
    },
  },
  { id: "deep-scratch", field: /^Your answer/, action: /^Submit$/, away: ".running" },
  { id: "fat-cat", field: /^To/, action: /^Check range$/, away: ".tries-left" },
  { id: "price-check", field: /^Your estimate/, action: /^Check price$/, away: ".source" },
  {
    id: "shedding-season",
    field: /^Your word/,
    action: /^Submit$/,
    away: ".kit-lives",
    async setup(game) {
      await game.locator('[data-rung="2"]').tap();
    },
  },
];

for (const { id, field, role, action, away, setup } of KEYBOARD_GAMES) {
  test(`${id}: with the keyboard open, its field, button and clue fit above it`, async ({ page, request }) => {
    await page.addInitScript(() => {
      const shifts: number[] = [];
      (window as unknown as { __shifts: number[] }).__shifts = shifts;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
          if (!e.hadRecentInput) shifts.push(e.value);
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await serveAsToday(page, request, id);
    await page.goto("/play/?p=1");
    const game = page.frameLocator('iframe[title="Daily puzzle"]');
    await game.getByRole("button", { name: /^Start/ }).first().tap();
    await setup?.(game);
    await page.waitForTimeout(600);
    const hostShift = () => page.evaluate(() => (window as unknown as { __shifts: number[] }).__shifts.reduce((a, b) => a + b, 0));
    const before = await hostShift();

    // The compact layout comes with the tap on the field, before the keyboard has finished
    // opening: it moves in answer to the player's own tap, never later on its own.
    const input = game.getByRole(role ?? "textbox", { name: field });
    await input.tap();
    await expect(game.locator("html")).toHaveAttribute("data-pp-keyboard", "open");
    const bottom = await openKeyboard(page, 300);
    const context = game.locator("[data-keyboard-context]");
    const shown: Locator[] = [];
    for (const el of await context.all()) if (((await el.boundingBox())?.height ?? 0) > 0) shown.push(el);
    expect(shown.length).toBeGreaterThan(0);
    await aboveKeyboard(page, bottom, input, game.getByRole("button", { name: action }), ...shown);

    // Tapping away (on plain text in the game) closes it and brings the full layout back.
    await game.locator(away).first().tap();
    await openKeyboard(page, 0);
    await expect(input).not.toBeFocused();
    await expect(game.locator("html")).not.toHaveAttribute("data-pp-keyboard", "open");

    // The host page around the game never moves for it. (Chrome flags no shift inside a game
    // frame as input, not even a plain button tap's, so the frame's own moves can't be budgeted here.)
    await page.waitForTimeout(300);
    expect((await hostShift()) - before).toBeLessThanOrEqual(0.01);
  });
}
