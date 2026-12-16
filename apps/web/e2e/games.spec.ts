import { expect, type Page, test } from "@playwright/test";
import { latestPublishablePuzzleNumber } from "@purrhaps/core";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

async function openDay(page: Page, day: number, name: string) {
  if (day > latestPublishablePuzzleNumber()) {
    const response = await page.request.get(`/cdn/daily/${day}/manifest.json`);
    test.skip(response.status() === 404, "Outside publication window. Assemble locally with --through 9.");
  }
  await page.clock.setFixedTime(new Date("2026-12-16T18:00:00Z"));
  await page.goto("/");
  for (let i = 1; i < day; i++) {
    await page.getByRole("button", { name: "Next day →" }).tap();
    await expect(page.locator("main")).toHaveAttribute("data-puzzle-number", String(i + 1));
  }
  await page.getByRole("region", { name }).getByRole("link", { name: "Play" }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  return page.frameLocator("iframe");
}

async function reloadAfterSave(page: Page, day: number) {
  await expect.poll(() => page.evaluate((n) => localStorage.getItem(`dg:v2:state:${n}`), day)).not.toBeNull();
  await page.reload();
}

async function verifyResult(page: Page, score: string) {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(score);
  await page.reload();
  await expect(dialog).toContainText(score);
  await expect(dialog.getByTestId("stat-played")).toHaveText("1");
  await dialog.getByLabel("Close").tap();
  await page.getByRole("link", { name: "Purrhaps" }).tap();
  await expect(page.getByLabel("Your result")).toContainText(score);
  await expect(page.getByRole("link", { name: "View board" })).toBeVisible();
}

test("Runout saves a touch shot and clears in three without a tiebreaker", async ({ page }) => {
  const frame = await openDay(page, 2, "Runout");
  const table = frame.locator("canvas");
  const shoot = frame.getByRole("button", { name: "Shoot" });
  const shots = [[106, 360, 60], [216, 331, 65], [96, 146, 65]] as const;
  for (const [i, [x, y, power]] of shots.entries()) {
    const box = (await table.boundingBox())!;
    await table.tap({ position: { x: (x + 16) * box.width / 332, y: (y + 16) * box.height / 512 } });
    await frame.getByRole("slider").fill(String(power));
    await shoot.tap();
    if (i === 0) await reloadAfterSave(page, 2);
    if (i < 2) await expect(frame.locator("main")).toContainText(`Aim for ${8 + i}`);
  }
  await verifyResult(page, "3 shots · Perfect!");
});

test("Time Warp retains swaps and awards partial credit", async ({ page }) => {
  const frame = await openDay(page, 3, "Time Warp");
  const rows = frame.locator("li button");
  await expect(rows).toHaveCount(8);
  const second = await rows.nth(1).locator("span").nth(1).innerText();
  await rows.first().tap();
  await expect(rows.first()).toHaveAttribute("aria-pressed", "true");
  await rows.nth(1).tap();
  await reloadAfterSave(page, 3);
  await expect(rows.first()).toContainText(second);
  await frame.getByText("Lock in order").tap();
  await verifyResult(page, "11/28 pairs in order");
});

test("Price Check restores a partial receipt and scores all five estimates", async ({ page }) => {
  const frame = await openDay(page, 4, "Price Check");
  for (const [i, guess] of ["5.61", "2.06", "6.92", ".55", ".62"].entries()) {
    await frame.getByRole("textbox").fill(guess);
    await frame.getByText("Check price").tap();
    if (i === 0) await reloadAfterSave(page, 4);
    await expect(frame.locator(".receipt").nth(i + 1)).toContainText("100.0%");
  }
  await verifyResult(page, "100.0% accuracy");
});

test("One Under banks around the bumpers and saves a hole in one", async ({ page }) => {
  const game = await openDay(page, 5, "One Under");
  const canvas = game.locator("canvas");
  const box = (await canvas.boundingBox())!;
  await canvas.tap({ position: { x: 296 * box.width / 332, y: 40 * box.height / 512 } });
  await game.getByRole("slider").fill("66");
  await game.getByRole("button", { name: "Putt" }).tap();
  await verifyResult(page, "Hole in one!");
});

test("Odd One Out scores one choice per round, including across reloads", async ({ page }) => {
  const game = await openDay(page, 6, "Odd One Out");
  const answers = ["Fennec", "August", "Bergen", "Fe", "Rotorcraft", "Triton"];
  for (const [i, name] of answers.entries()) {
    await game.getByRole("button", { name, exact: true }).tap();
    if (i === 0) await reloadAfterSave(page, 6);
    if (i < 5) await game.getByText("Next round").tap();
  }
  await verifyResult(page, "6/6 correct");
});

test("Ricochet gives one launch and counts unique paw prints", async ({ page }) => {
  const game = await openDay(page, 7, "Ricochet");
  await game.getByRole("slider").fill("100");
  await game.getByRole("button", { name: "Launch" }).tap();
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 9000 });
  await verifyResult(page, "2/12 paws");
});

test("Six Degrees allows a shortest route and restores the first link", async ({ page }) => {
  const game = await openDay(page, 8, "Six Degrees");
  await game.getByText("Catch Me If You Can").tap();
  await reloadAfterSave(page, 8);
  await game.getByText("The Wolf of Wall Street").tap();
  await game.getByRole("button", { name: /Barbie/ }).tap();
  await verifyResult(page, "3 links");
});

test("Ranked scores the eight planets by equatorial diameter", async ({ page }) => {
  const game = await openDay(page, 9, "Ranked");
  const names = ["Jupiter", "Saturn", "Uranus", "Neptune", "Earth", "Venus", "Mars", "Mercury"];
  const rows = game.locator("li button");
  for (const [i, name] of names.entries()) {
    if ((await rows.nth(i).innerText()).includes(name)) continue;
    await rows.nth(i).tap();
    await expect(rows.nth(i)).toHaveAttribute("aria-pressed", "true");
    await game.getByText(name, { exact: true }).tap();
    await expect(rows.nth(i)).toContainText(name);
  }
  await game.getByText("Lock in order").tap();
  await verifyResult(page, "28/28 pairs in order");
});
