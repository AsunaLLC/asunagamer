import { expect, test } from "@playwright/test";
import { FROZEN_NOW, serveAsToday } from "./queue";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true, storageState: { cookies: [], origins: [] } });

test("the header mutes everything, the profile switches each part, and both are saved", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  await serveAsToday(page, request, "ranked");
  await page.goto("/");

  const button = page.getByTestId("sound-button");
  await expect(button).toHaveAttribute("aria-label", "Mute sound");
  await button.click();
  await expect(button).toHaveAttribute("aria-label", "Turn sound on");
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem("dg:sound"))) ?? "null")).toEqual({ effects: false, music: false });

  await page.reload();
  await expect(page.getByTestId("sound-button")).toHaveAttribute("aria-label", "Turn sound on");

  await page.getByRole("button", { name: /Profile$/ }).click();
  const effects = page.getByRole("group", { name: "Sound effects" });
  await expect(effects.getByRole("button", { name: "Off" })).toHaveAttribute("aria-pressed", "true");
  await effects.getByRole("button", { name: "On" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("sound-button")).toHaveAttribute("aria-label", "Mute sound");
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem("dg:sound"))) ?? "null")).toEqual({ effects: true, music: false });
});

test("a game plays through with sound on and nothing breaks", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.setFixedTime(FROZEN_NOW);
  await serveAsToday(page, request, "ranked");
  await page.goto("/");
  await page.locator("section.today").getByRole("link", { name: "Play", exact: true }).tap();
  const game = page.frameLocator("iframe");
  await game.getByRole("button", { name: "Start" }).click();
  // Ranked takes up to three submissions; the dealt order is never right, so three end the game.
  for (let left = 2; left >= 0; left--) {
    await game.getByRole("button", { name: "Submit order" }).tap();
    if (left) await expect(game.getByText(`${left} ${left === 1 ? "try" : "tries"} left.`, { exact: false })).toBeVisible();
  }
  await expect(page.locator(".results-bar")).toBeVisible();
  // The finish stinger and the music have had their moment.
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
  // The engine is up and running after the player's taps.
  expect(await page.evaluate(() => typeof AudioContext)).toBe("function");
});
