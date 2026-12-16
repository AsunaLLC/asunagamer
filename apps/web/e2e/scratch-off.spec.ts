import { expect, test } from "@playwright/test";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

test("Scratch Off scratches a sticker, resumes, forgives the guess and reviews the credited paragraph", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(FROZEN_NOW);
  await serveAsToday(page, request, "scratch-off");
  // Today's first puzzle; plain /play/ would move on to puzzle 2 once it's finished.
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await expect(game.getByRole("dialog", { name: "How to play Scratch Off" })).toBeVisible({ timeout: 10_000 });
  await game.getByRole("button", { name: "Start" }).tap();

  // Choosing a sticker costs nothing; scratching it does.
  await game.getByRole("button", { name: /^Paw sticker 7 of 24/ }).tap();
  await expect(game.getByRole("button", { name: /^Paw sticker 7 of 24/ })).toHaveAttribute("aria-pressed", "true");
  await game.getByRole("button", { name: "Scratch it off for a paw" }).tap();
  await expect(game.locator(".word.scratched")).toHaveText("Australia");
  await game.getByRole("textbox", { name: /Your guess/ }).fill("kangaroo");
  await game.getByRole("button", { name: "Pounce", exact: true }).tap();
  await expect(game.getByText("Not “kangaroo”. 3 paws left.")).toBeVisible();
  // A repeat is turned away for free.
  await game.getByRole("textbox", { name: /Your guess/ }).fill("The Kangaroo");
  await game.getByRole("button", { name: "Pounce", exact: true }).tap();
  await expect(game.getByText("You already pounced on that one.")).toBeVisible();

  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v3:state:scratch-off"))).toContain("kangaroo");
  await page.reload();
  await expect(game.locator(".word.scratched")).toHaveText("Australia");
  await expect(game.getByRole("dialog")).toHaveCount(0);
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await game.getByRole("textbox", { name: /Your guess/ }).fill("duck billed platypus");
  await game.getByRole("textbox", { name: /Your guess/ }).press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Pounced in 3/5 · 1 scratch");
  expect(await sharedBody(page)).toContain("Pounces ⬛🟪");
  await expect(dialog).not.toContainText(/platypus|australia/i);
  await dialog.getByLabel("Close").tap();

  await expect(game.locator(".review-title")).toHaveText("Platypus");
  await expect(game.locator(".para.review")).toContainText("instead of giving birth to live young");
  await expect(game.locator(".credit")).toContainText("revision 1385840908 of 15 November 2026");
  await expect(game.locator(".credit")).toContainText("CC BY-SA 4.0");

  await page.reload();
  await expect(dialog).toContainText("Pounced in 3/5 · 1 scratch");
  await expect(game.locator(".review-title")).toHaveText("Platypus");
  expect(errors).toEqual([]);
});
