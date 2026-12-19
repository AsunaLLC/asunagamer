import { type Locator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { FROZEN_NOW, serveAsToday } from "./queue";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

/**
 * Playwright has no on-screen keyboard, so the host page gets a stand-in
 * `visualViewport` that a test shrinks from the bottom, the way a phone
 * keyboard does (the layout viewport and `innerHeight` stay put).
 */
async function fakeKeyboard(page: Page) {
  await page.addInitScript(() => {
    if (window !== window.top) return;
    let covered = 0;
    const view = new EventTarget();
    Object.defineProperties(view, {
      width: { get: () => window.innerWidth },
      height: { get: () => window.innerHeight - covered },
      offsetTop: { get: () => 0 },
      offsetLeft: { get: () => 0 },
      pageTop: { get: () => window.scrollY },
      pageLeft: { get: () => window.scrollX },
      scale: { get: () => 1 },
    });
    Object.defineProperty(window, "visualViewport", { get: () => view });
    (window as unknown as { keyboard(px: number): void }).keyboard = (px) => {
      covered = px;
      view.dispatchEvent(new Event("resize"));
    };
  });
}

/** Open a keyboard tall enough to cover `field`, leaving `room` px above it. */
async function openKeyboardOver(page: Page, field: Locator, room: number) {
  const box = (await field.boundingBox())!;
  const height = await page.evaluate(() => window.innerHeight);
  const covered = Math.max(260, height - Math.max(room, box.y));
  await page.evaluate((px) => (window as unknown as { keyboard(px: number): void }).keyboard(px), covered);
  return height - covered;
}

/** Every one of `things` sits on the part of the screen the keyboard leaves. */
async function aboveKeyboard(page: Page, visibleBottom: number, ...things: Locator[]) {
  const top = await page.evaluate(() => document.querySelector('[data-screen-edge="top"]')?.getBoundingClientRect().bottom ?? 0);
  for (const thing of things) {
    await expect.poll(async () => {
      const box = (await thing.boundingBox())!;
      return box.y >= top - 1 && box.y + box.height <= visibleBottom + 1;
    }).toBe(true);
  }
}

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
