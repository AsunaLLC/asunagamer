import type { Locator, Page } from "@playwright/test";
import { ACCOUNTS_BUILD, expect, PREMIUM_BUILD, test } from "./fixtures";
import { FROZEN_NOW, finished, manifest, seedResults, TODAY } from "./queue";
import { playedFreeGame } from "./spin";
import { results } from "./results";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const WIDTHS = [320, 360, 390, 1280];

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  // The spinner stays open on its error line instead of landing and leaving for /spin/ mid-check.
  await page.route("**/cdn/levels/**", (route) => route.abort());
});

/** The open modal sits in the middle of the screen: the same gap on its left and right, within 1px. */
async function expectCentred(page: Page, where: string): Promise<Locator> {
  const dialog = page.locator("dialog[open]");
  await expect(dialog, where).toHaveCount(1);
  await expect(dialog, where).toBeVisible();
  const gaps = await dialog.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return { left: box.left, right: document.documentElement.clientWidth - box.right };
  });
  expect(Math.abs(gaps.left - gaps.right), `${where}: left ${gaps.left}px, right ${gaps.right}px`).toBeLessThanOrEqual(1);
  expect(gaps.left, `${where}: off the edge`).toBeGreaterThanOrEqual(15);
  return dialog;
}

async function close(dialog: Locator) {
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
}

/** Today's three finished, and the last one's results sheet open: the one with "Spin a random game". */
async function allDoneSheet(page: Page, request: Parameters<typeof manifest>[0], button = /^Spin a random game/) {
  await page.goto("/");
  const puzzles = (await manifest(request, TODAY)).puzzles;
  await seedResults(page, puzzles.map((p) => finished(TODAY, p.slot, p.game.id, { puzzleId: p.puzzleId })));
  await page.goto("/play/?p=3");
  const spin = results(page).getByRole("button", { name: button });
  await expect(spin).toBeVisible();
  return spin;
}

// The sheet's "Spin a random game" sits in the all-done block, whose layout rules (no margins on its
// children) once pinned the dialog to the screen's left edge. A modal must sit centred wherever it's rendered.
test("finishing the day, the results sheet's random game opens the spinner centred at every width", async ({ page, request }) => {
  // A guest, or on an accounts export the seeded subscriber: the spinner itself.
  const spin = await allDoneSheet(page, request);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 844 });
    await spin.click();
    const dialog = await expectCentred(page, `spinner at ${width}px`);
    await expect(dialog.getByTestId("spin-dialog")).toBeVisible();
    await close(dialog);
  }
});

test.describe("a free player on a Premium export", () => {
  test.use({ premium: false });

  test("finishing the day with the free random game played, the results sheet's offer opens the Premium sheet centred at every width", async ({ page, request }) => {
    test.skip(!PREMIUM_BUILD, "Premium is off in this export");
    await page.goto("/");
    await playedFreeGame(page, request);
    const spin = await allDoneSheet(page, request, /^Get unlimited random games/);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      await spin.click();
      const dialog = await expectCentred(page, `Premium sheet at ${width}px`);
      await expect(dialog.locator("[data-premium-gate]")).toBeVisible();
      await close(dialog);
    }
  });
});

test("every other dialog opens centred too: random game and profile on the home page, help and statistics in a game", async ({ page }) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: /^Random game/ }).click();
    await close(await expectCentred(page, `home random game at ${width}px`));
    await page.getByRole("button", { name: /Open Profile$/ }).click();
    await close(await expectCentred(page, `profile at ${width}px`));

    await page.goto("/play/?p=1");
    await page.getByRole("button", { name: "How to play" }).click();
    await close(await expectCentred(page, `help at ${width}px`));
    await page.getByRole("button", { name: "Statistics" }).click();
    await close(await expectCentred(page, `statistics at ${width}px`));
  }
});

test.describe("guest on an accounts export", () => {
  test.use({ player: "guest" });

  test("the sign-in dialog opens centred at every width", async ({ page }) => {
    test.skip(!ACCOUNTS_BUILD, "Guest-only export: no sign-in");
    await page.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: {} } }));
    await page.goto("/");
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await close(await expectCentred(page, `sign-in at ${width}px`));
    }
  });
});
