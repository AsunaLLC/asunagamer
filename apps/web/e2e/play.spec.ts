import { expect, type Page, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 770 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T18:00:00Z"));
});

async function reloadAfterSave(page: Page) {
  // The iframe sends state to the parent asynchronously via postMessage.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((key) => key.endsWith(":state:1")))).toBe(true);
  await page.reload();
}

test("runs the first rack perfectly by touch, saves shots and locks the result", async ({ page }) => {
  await page.goto("/playtest/?game=runout");
  const frame = page.frameLocator("iframe");
  const table = frame.locator("canvas");
  const power = frame.getByRole("slider");
  const shoot = frame.getByRole("button", { name: "Shoot" });
  const shots = [[194, 120, 60], [84, 149, 65], [204, 338, 65]] as const;
  for (const [i, [x, y, strength]] of shots.entries()) {
    const box = (await table.boundingBox())!;
    await table.tap({ position: { x: (x + 16) * box.width / 332, y: (y + 16) * box.height / 512 } });
    await power.fill(String(strength));
    await shoot.tap();
    if (i === 0) await reloadAfterSave(page);
    if (i < 2) await expect(frame.locator("main")).toContainText(`Aim for ${8 + i}`);
  }
  await expect(page.locator("footer")).toHaveText("3 shots · Perfect!");
  await page.reload();
  await expect(page.locator("footer")).toHaveText("3 shots · Perfect!");
  await expect(shoot).toBeHidden();
});

test("switches games without losing the timeline or polluting the daily result", async ({ page }) => {
  await page.goto("/playtest/?game=time-warp");
  const frame = page.frameLocator("iframe");
  const rows = frame.locator("li button");
  await expect(rows).toHaveCount(8);
  const second = await rows.nth(1).locator("span").nth(1).innerText();
  await rows.first().tap();
  await expect(rows.first()).toHaveAttribute("aria-pressed", "true");
  await rows.nth(1).tap();
  await expect(rows.first()).toContainText(second);
  await reloadAfterSave(page);
  await expect(rows.first()).toContainText(second);
  await frame.getByText("Lock in order").tap();
  await expect(page.locator("footer")).toContainText("/28 pairs in order");
  await page.getByLabel("Choose game").selectOption("price-check");
  await expect(frame.getByRole("textbox")).toBeVisible();
  await expect(page.locator("footer")).toHaveCount(0);
  for (const [i, guess] of [".62", "1.03", "1.91", "6.92", ".55"].entries()) {
    await frame.getByRole("textbox").fill(guess);
    await frame.getByText("Check price").tap();
    await expect(frame.locator(".receipt").nth(i + 1)).toContainText("100.0%");
  }
  await expect(page.locator("footer")).toHaveText("100.0% accuracy");
  expect(await page.evaluate(() => localStorage.getItem("dg:v2:results"))).toBeNull();
});
