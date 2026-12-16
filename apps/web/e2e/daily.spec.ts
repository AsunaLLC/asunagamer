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

test("only today's puzzle is playable: /play/?n= is ignored", async ({ page }) => {
  await page.goto("/");
  const n = await page.locator("[data-puzzle-number]").getAttribute("data-puzzle-number");
  await page.goto(`/play/?n=${Number(n) + 3}`);
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", n!);
});

test("a day without its own game shows 'not ready' (via the Next day simulator)", async ({ page }) => {
  await page.goto("/");
  const main = page.locator("main[data-puzzle-number]");
  const n = Number(await main.getAttribute("data-puzzle-number"));

  await page.getByRole("button", { name: "Next day →" }).click();
  await expect(main).toHaveAttribute("data-puzzle-number", String(n + 1));
  await expect(page.getByRole("status").filter({ hasText: "simulating 1 day ahead" })).toBeVisible();
  // Word Hunt is never offered again: the next day has no game yet.
  await expect(page.getByRole("heading", { name: "Not ready yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Play", exact: true })).toHaveCount(0);

  await page.goto("/play/");
  await expect(page.getByText("Today's game isn't ready yet.")).toBeVisible();
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Back to real today" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", String(n));
  await expect(page.getByRole("heading", { name: "Word Hunt" })).toBeVisible();
});

test("game runs in an opaque-origin sandbox", async ({ page }) => {
  await page.goto("/play/");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");
});
