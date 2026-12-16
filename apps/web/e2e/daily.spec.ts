import { expect, type FrameLocator, type Page, test } from "@playwright/test";

async function typeWord(game: FrameLocator, word: string) {
  for (const ch of word) await game.getByRole("button", { name: ch, exact: true }).click();
  await game.getByRole("button", { name: "Enter", exact: true }).click();
}

async function todaysAnswer(page: Page, request: import("@playwright/test").APIRequestContext) {
  const n = await page.locator("[data-puzzle-number]").first().getAttribute("data-puzzle-number");
  const manifest = await (await request.get(`/cdn/daily/${n}/manifest.json`)).json();
  return { n, answer: manifest.puzzle.answer as string };
}

test("landing → play → solve → landing shows the result", async ({ page, request }) => {
  await page.goto("/");
  const today = page.getByRole("region", { name: "Word Hunt" });
  await expect(today).toBeVisible();
  await expect(page.getByText(/Today's daily game · #\d+/)).toBeVisible();
  await expect(today).toContainText("Find the hidden five-letter word in six tries.");

  const { answer } = await todaysAnswer(page, request);
  const miss = answer === "slate" ? "crane" : "slate";

  await today.getByRole("link", { name: "Play" }).click();
  await expect(page).toHaveURL(/\/play\/$/);
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await typeWord(game, miss);

  // Half-way through: the landing page offers to continue.
  await page.getByRole("link", { name: "Daily Guesser" }).click();
  await expect(page.getByRole("region", { name: "Word Hunt" }).getByRole("link", { name: "Continue" })).toBeVisible();
  await page.getByRole("link", { name: "Continue" }).click();

  await typeWord(page.frameLocator('iframe[title="Daily puzzle"]'), answer);
  const results = page.getByRole("dialog", { name: /solved/i });
  await expect(results).toContainText("2/6");
  await expect(results.getByTestId("stat-played")).toHaveText("1");

  await page.goto("/");
  const solved = page.getByRole("region", { name: "Word Hunt" });
  await expect(solved).toContainText("You found it in 2/6");
  await expect(solved.getByRole("button", { name: "Share" })).toBeVisible();
  await expect(solved).toContainText("Next puzzle in");

  // The result survives a reload, and View board reopens the finished game.
  await page.reload();
  await expect(page.getByRole("region", { name: "Word Hunt" })).toContainText("You found it in 2/6");
  await page.getByRole("link", { name: "View board" }).click();
  await expect(page.getByRole("dialog", { name: /solved/i })).toBeVisible();
  await expect(page.frameLocator('iframe[title="Daily puzzle"]').locator(".tile.hit")).toHaveCount(
    5 + [...miss].filter((c, i) => answer[i] === c).length,
  );
});

test("recent puzzles link to the archive", async ({ page }) => {
  await page.goto("/");
  const recent = page.getByRole("region", { name: "Recent puzzles" });
  const rows = recent.getByRole("link");
  await expect(rows.first()).toContainText("Word Hunt");
  await expect(rows.first()).toContainText("Play →");
  await rows.first().click();
  await expect(page).toHaveURL(/\/play\/\?n=\d+$/);
  await expect(page.getByText(/archive/)).toBeVisible();
});

test("old /?n= links redirect to the game", async ({ page }) => {
  await page.goto("/?n=3");
  await expect(page).toHaveURL(/\/play\/\?n=3$/);
  await expect(page.locator("main[data-puzzle-number='3']")).toBeVisible();
});

test("game runs in an opaque-origin sandbox", async ({ page }) => {
  await page.goto("/play/");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");
});
