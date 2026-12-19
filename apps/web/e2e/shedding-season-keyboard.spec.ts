import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { aboveKeyboard, fakeKeyboard, openKeyboard } from "./keyboard";
import { FROZEN_NOW, serveAsToday } from "./queue";

/**
 * Shedding Season is the acceptance test for typing on a phone: a 390×844
 * screen with a 300px keyboard leaves about 480px under the top bar, and the
 * player still needs the fur ball's letters, the rung they're typing (its clue
 * and slots), the rungs either side of it (the word it sheds from, and to),
 * the box and Submit.
 */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const KEYBOARD = 300;

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  await fakeKeyboard(page);
  const manifest = await serveAsToday(page, request, "shedding-season");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: /^Start/ }).first().tap();
  return { game, rungs: (manifest.puzzle as { rungs: unknown[] }).rungs.length };
}

const rung = (game: FrameLocator, i: number) => game.locator(`[data-rung="${i}"]`);
const field = (game: FrameLocator) => game.getByRole("textbox", { name: /^Your word/ });

/** Pick rung `i`, tap the box and let the keyboard come up. Returns the visible bottom. */
async function typeOn(page: Page, game: FrameLocator, i: number) {
  await rung(game, i).tap();
  await field(game).tap();
  await expect(game.locator("html")).toHaveAttribute("data-pp-keyboard", "open");
  return openKeyboard(page, KEYBOARD);
}

for (const [where, pick] of [["the top rung", 0], ["a middle rung", 2], ["the bottom rung", -1]] as const) {
  test(`Shedding Season with the keyboard up on ${where}: letters, the rung and its neighbours, the box and Submit all fit`, async ({ page, request }) => {
    const { game, rungs } = await open(page, request);
    const i = pick < 0 ? rungs + pick : pick;
    const bottom = await typeOn(page, game, i);

    const near = [i - 1, i, i + 1].filter((j) => j >= 0 && j < rungs);
    await aboveKeyboard(page, bottom, game.locator(".furball"), ...near.map((j) => rung(game, j)), field(game), game.getByRole("button", { name: "Submit" }));
    // The rest of the ladder steps aside while the keyboard is up.
    for (let j = 0; j < rungs; j++) {
      if (near.includes(j)) await expect(rung(game, j)).toBeVisible();
      else await expect(rung(game, j)).toBeHidden();
    }

    // Typing still fills the rung being typed.
    await field(game).pressSequentially("ab");
    await expect(rung(game, i).locator(".slot.filled")).toHaveCount(2);

    // Tapping away puts the keyboard down and brings the whole ladder back.
    await game.locator(".kit-lives").tap();
    await openKeyboard(page, 0);
    await expect(game.locator("html")).not.toHaveAttribute("data-pp-keyboard", "open");
    for (let j = 0; j < rungs; j++) await expect(rung(game, j)).toBeVisible();
  });
}

test("Shedding Season: a tap on the box the game focused itself brings the compact layout without losing focus", async ({ page, request }) => {
  const { game } = await open(page, request);
  // Picking a rung focuses the box without a keyboard (the game does it, not the player).
  await rung(game, 1).tap();
  await expect(field(game)).toBeFocused();
  await expect(game.locator("html")).not.toHaveAttribute("data-pp-keyboard", "open");
  // The player's tap on it is what brings the keyboard: the layout follows, and the box keeps focus.
  await field(game).tap();
  await expect(game.locator("html")).toHaveAttribute("data-pp-keyboard", "open");
  await expect(field(game)).toBeFocused();
});
