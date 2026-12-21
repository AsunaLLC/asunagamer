import { expect, type Page } from "@playwright/test";

/**
 * Wait until the page stops moving: the host scrolls and refits the game frame
 * just after the intro closes or a game grows, so measure boxes (for
 * `page.mouse` or a touch drag) only once the scroll and the frame hold still.
 */
export async function settled(page: Page): Promise<void> {
  const snapshot = () =>
    page.evaluate(
      () =>
        new Promise<string>((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              const slot = document.querySelector(".game-slot")?.getBoundingClientRect();
              resolve(`${Math.round(window.scrollY)} ${Math.round(slot?.top ?? 0)} ${Math.round(slot?.height ?? 0)}`);
            }),
          ),
        ),
    );
  let last = await snapshot();
  await expect
    .poll(async () => {
      const now = await snapshot();
      const still = now === last;
      last = now;
      return still;
    }, { intervals: [50, 50, 100, 100, 200] })
    .toBe(true);
}

/**
 * The staging build's strip at the top of the screen, in px (0 in production). It takes its height
 * from the first screen, so a check that a production layout fits one screen allows for it.
 */
export async function stagingStrip(page: Page): Promise<number> {
  return page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--staging-strip")) || 0);
}
