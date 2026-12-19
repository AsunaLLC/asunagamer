import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Playwright has no on-screen keyboard, so the host page gets a stand-in
 * `visualViewport` that `openKeyboard` shrinks from the bottom, the way a
 * phone keyboard does (the layout viewport and `innerHeight` stay put).
 */
export async function fakeKeyboard(page: Page) {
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

/** Cover the bottom `px` of the screen with the stand-in keyboard (0 closes it). Returns the visible bottom. */
export async function openKeyboard(page: Page, px: number): Promise<number> {
  return page.evaluate((covered) => {
    (window as unknown as { keyboard(px: number): void }).keyboard(covered);
    return window.innerHeight - covered;
  }, px);
}

/** Open a keyboard tall enough to cover `field`, leaving `room` px above it. Returns the visible bottom. */
export async function openKeyboardOver(page: Page, field: Locator, room: number): Promise<number> {
  const box = (await field.boundingBox())!;
  const height = await page.evaluate(() => window.innerHeight);
  return openKeyboard(page, Math.max(260, height - Math.max(room, box.y)));
}

/** Every one of `things` sits on the part of the screen the keyboard and the top bar leave. */
export async function aboveKeyboard(page: Page, visibleBottom: number, ...things: Locator[]) {
  const top = await page.evaluate(() => document.querySelector('[data-screen-edge="top"]')?.getBoundingClientRect().bottom ?? 0);
  for (const thing of things) {
    await expect
      .poll(async () => {
        const box = await thing.boundingBox();
        return !!box && box.y >= top - 1 && box.y + box.height <= visibleBottom + 1;
      })
      .toBe(true);
  }
}
