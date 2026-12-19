import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { FROZEN_NOW, serveAsToday } from "./queue";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

interface FatCatPuzzle {
  questions: { question: string; answer: number; unit: string }[];
}

/** Fat Cat's first question (the Moon, 384,400 km), with its range boxes. */
async function openFatCat(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const { puzzle } = await serveAsToday(page, request, "fat-cat");
  const q1 = (puzzle as FatCatPuzzle).questions[0]!;
  expect(q1).toMatchObject({ answer: 384_400, unit: "km" });
  await page.goto("/");
  await page.getByRole("region", { name: "Fat Cat" }).getByRole("link", { name: "Play" }).tap();
  const game = page.frameLocator("iframe");
  await game.getByRole("button", { name: "Start" }).tap();
  const range = async (low: number, high: number) => {
    await game.getByRole("textbox", { name: /^From/ }).fill(String(low));
    await game.getByRole("textbox", { name: /^To/ }).fill(String(high));
    await game.getByRole("button", { name: "Check range", exact: true }).tap();
  };
  return { game, range };
}

test.describe("Fat Cat in each system", () => {
  test.describe("metric", () => {
    test.use({ units: "metric" });
    test("asks in kilometres and catches the exact answer", async ({ page, request }) => {
      const { game, range } = await openFatCat(page, request);
      await expect(game.getByRole("heading", { name: /in kilometres\?$/ })).toBeVisible();
      await expect(game.getByRole("textbox", { name: "From (km)" })).toBeVisible();
      await range(384_400, 384_400);
      await expect(game.locator(".solved .answer")).toHaveText("384,400 km");
      await expect(game.locator(".solved")).toContainText(": 100 points.");
    });
  });

  test.describe("imperial", () => {
    test.use({ units: "imperial" });
    test("asks in miles, catches the answer as shown and scores it the same", async ({ page, request }) => {
      const { game, range } = await openFatCat(page, request);
      await expect(game.getByRole("heading", { name: /in miles\?$/ })).toBeVisible();
      await expect(game.getByRole("textbox", { name: "From (mi)" })).toBeVisible();
      // 384,400 km is 238,855 mi, shown as 239,000 mi: typing what's shown is exact.
      await range(239_000, 239_000);
      await expect(game.locator(".solved .answer")).toHaveText("239,000 mi");
      await expect(game.locator(".solved")).toContainText(": 100 points.");
      // Saved in kilometres, whatever the player typed.
      const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("dg:v3:state:fat-cat") ?? "null")?.guesses?.[0] ?? null);
      await expect.poll(saved).toEqual([[384_400, 384_400]]);
    });
  });
});

test.describe("region default", () => {
  test.use({ units: null, locale: "en-GB" });
  test("the UK matches metric with miles for distances", async ({ page, request }) => {
    await page.clock.setFixedTime(FROZEN_NOW);
    await serveAsToday(page, request, "ranked");
    await page.goto("/");
    await page.getByRole("button", { name: /Profile$/ }).click();
    const units = page.getByRole("group", { name: "Units" });
    await expect(units.getByRole("button")).toHaveCount(2);
    await expect(units.getByRole("button", { pressed: true })).toHaveCount(0);
    await units.getByRole("button", { name: "Metric" }).tap();
    await page.getByRole("button", { name: "Match my region" }).tap();
    await expect(units.getByRole("button", { pressed: true })).toHaveCount(0);
  });
});

async function pickUnits(page: Page, system: "Metric" | "Imperial") {
  await page.getByRole("button", { name: /Profile$/ }).click();
  const units = page.getByRole("group", { name: "Units" });
  await units.getByRole("button", { name: system }).click();
  await expect(units.getByRole("button", { name: system })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
}

test.describe("region default, then a choice", () => {
  test.use({ units: null, locale: "en-US" });
  test("units default to the region, switch in the profile and redraw an open game", async ({ page, context, request }) => {
    await page.clock.setFixedTime(FROZEN_NOW);
    await serveAsToday(page, request, "ranked");
    await page.goto("/");

    // en-US matches imperial until the player chooses.
    await page.getByRole("button", { name: /Profile$/ }).click();
    const units = page.getByRole("group", { name: "Units" });
    await expect(units.getByRole("button", { name: "Imperial" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Match my region" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await pickUnits(page, "Metric");
    expect(await page.evaluate(() => localStorage.getItem("dg:v2:units"))).toBe("metric");

    await page.locator("section.today").getByRole("link", { name: "Play", exact: true }).tap();
    const game = page.frameLocator("iframe");
    await game.getByRole("button", { name: "Start" }).click();
    // Ranked takes up to three submissions; the dealt order is never right, so three end the game.
    for (let left = 2; left >= 0; left--) {
      await game.getByRole("button", { name: "Submit order" }).tap();
      if (left) await expect(game.getByText(`${left} ${left === 1 ? "try" : "tries"} left.`, { exact: false })).toBeVisible();
    }
    const truth = game.getByRole("table", { name: "Your order beside the real order" }).locator(".review-truth");
    await expect(truth.first()).toContainText("142,984 km");

    // Switching in another tab redraws the open game in miles; the order and score don't move.
    const other = await context.newPage();
    await other.goto("/");
    await pickUnits(other, "Imperial");
    await expect(truth.first()).toContainText("88,800 mi");
    await expect(game.locator(".play-review")).not.toContainText(" km");
    await other.close();

    // The choice is saved: the game opens in miles again.
    await page.reload();
    await expect(truth.first()).toContainText("88,800 mi");
  });
});
