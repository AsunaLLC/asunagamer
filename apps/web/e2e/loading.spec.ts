import { catalogPath, type DailyCatalog, gameEntryPath, manifestPath } from "@purrhaps/core";
import { expect, test } from "@playwright/test";
import { FROZEN_NOW, TODAY } from "./queue";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

test("Mewtex holds the game's box while it loads, then the game opens with the host's font", async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**/cdn/${manifestPath(TODAY)}`, async (route) => {
    await held;
    await route.continue();
  });

  await page.goto("/play/");
  await expect(page.getByRole("status").filter({ hasText: "Loading today's puzzles…" })).toBeVisible();
  const box = await page.locator(".game-slot").boundingBox();
  release();

  await expect(page.frameLocator('iframe[title="Daily puzzle"]').getByRole("button").first()).toBeVisible();
  await expect(page.locator(".game-loading")).toHaveCount(0);
  // Same place before and after: nothing jumps when the game arrives. It only grows, to fit the game.
  const after = (await page.locator(".game-slot").boundingBox())!;
  expect({ x: after.x, y: after.y, width: after.width }).toEqual({ x: box!.x, y: box!.y, width: box!.width });
  expect(after.height).toBeGreaterThanOrEqual(box!.height);

  const frame = page.frames().find((f) => f !== page.mainFrame())!;
  const faces = await frame.evaluate(() => [...document.fonts].map((f) => `${f.family.replace(/"/g, "")} ${f.status}`));
  expect(faces).toContain("Purrhaps Nunito loaded");
});

test("game bundles don't inline the font: the host sends it", async ({ request }) => {
  const { days } = (await (await request.get(`/cdn/${catalogPath()}`)).json()) as DailyCatalog;
  for (const { game } of days.flatMap((d) => d.puzzles)) {
    const html = await (await request.get(`/cdn/${gameEntryPath(game)}`)).text();
    expect(html, game.id).not.toContain("font/woff2");
  }
});
