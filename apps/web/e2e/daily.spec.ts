import { expect, type FrameLocator, test } from "@playwright/test";

async function typeWord(game: FrameLocator, word: string) {
  for (const ch of word) await game.getByRole("button", { name: ch, exact: true }).click();
  await game.getByRole("button", { name: "Enter", exact: true }).click();
}

test("plays today's puzzle to the end and keeps the result", async ({ page, request }) => {
  await page.goto("/");
  const main = page.locator("main[data-puzzle-number]");
  await expect(main).toBeVisible();
  const n = await main.getAttribute("data-puzzle-number");

  const manifest = await (await request.get(`/cdn/daily/${n}/manifest.json`)).json();
  const answer: string = manifest.puzzle.answer;
  const miss = answer === "slate" ? "crane" : "slate";

  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await typeWord(game, miss);
  await typeWord(game, answer);

  const results = page.getByRole("dialog", { name: /solved/i });
  await expect(results).toBeVisible();
  await expect(results).toContainText("2/6");
  await expect(results.getByTestId("stat-played")).toHaveText("1");

  // The result and the board survive a reload.
  await page.reload();
  await expect(page.getByRole("dialog", { name: /solved/i })).toBeVisible();
  await expect(page.frameLocator('iframe[title="Daily puzzle"]').locator(".tile.hit")).toHaveCount(5 + [...miss].filter((c, i) => answer[i] === c).length);
});

test("game runs in an opaque-origin sandbox", async ({ page }) => {
  await page.goto("/");
  const frame = page.locator('iframe[title="Daily puzzle"]');
  await expect(frame).toHaveAttribute("sandbox", "allow-scripts");
});
