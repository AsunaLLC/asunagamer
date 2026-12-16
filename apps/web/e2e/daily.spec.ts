import { expect, type FrameLocator, type Page, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T18:00:00Z"));
});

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
  const today = page.getByRole("region", { name: "Pounce" });
  await expect(today).toBeVisible();
  await expect(page.getByText(/Today's game by Mewtex · #\d+/)).toBeVisible();
  await expect(today).toContainText("Pounce on the hidden five-letter word. Six lives.");

  const { answer } = await todaysAnswer(page, request);
  const miss = answer === "slate" ? "crane" : "slate";

  await today.getByRole("link", { name: "Play" }).click();
  await expect(page).toHaveURL(/\/play\/$/);
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  // A fresh puzzle opens on the how-to-play screen, with its demo and Mewtex's dare.
  await expect(game.getByRole("dialog", { name: "How to play Pounce" })).toBeVisible();
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.getByText(/^Mewtex:/)).toBeVisible();
  await game.getByRole("button", { name: "Start" }).click();
  await typeWord(game, miss);
  // Mewtex watches from the top bar and reacts to the guess.
  await expect(page.locator(".watcher-bubble.visible")).not.toBeEmpty();

  // Half-way through: the landing page offers to continue.
  await page.getByRole("link", { name: "Purrhaps" }).click();
  await expect(page.getByRole("region", { name: "Pounce" }).getByRole("link", { name: "Continue" })).toBeVisible();
  await page.getByRole("link", { name: "Continue" }).click();
  // Resuming skips the intro.
  await expect(page.frameLocator('iframe[title="Daily puzzle"]').locator(".tile.miss, .tile.near, .tile.hit").first()).toBeVisible();
  await expect(page.frameLocator('iframe[title="Daily puzzle"]').getByRole("dialog")).toHaveCount(0);

  await typeWord(page.frameLocator('iframe[title="Daily puzzle"]'), answer);
  const results = page.getByRole("dialog").filter({ hasText: /#\d+ · 2\/6/ });
  await expect(results).toBeVisible();
  await expect(results.getByRole("heading", { name: "You landed it!" })).toBeVisible();
  await expect(results.getByRole("heading", { name: "Score tiers" })).toBeVisible();
  await expect(results.getByTestId("stat-played")).toHaveText("1");
  await expect(results.getByTestId("stat-purrfects")).toHaveText("0");
  await expect(results.getByTestId("tier-great")).toHaveText("1");
  await expect(results.getByTestId("tier-great")).toHaveClass(/\bcurrent\b/);

  await page.goto("/");
  const solved = page.getByRole("region", { name: "Pounce" });
  await expect(solved).toContainText("Solved · 2/6");
  await expect(solved.getByRole("button", { name: "Share" })).toBeVisible();
  await expect(solved).toContainText("Next pounce in");

  // The result survives a reload, and View board reopens the finished game.
  await page.reload();
  await expect(page.getByRole("region", { name: "Pounce" })).toContainText("Solved · 2/6");
  await page.getByRole("link", { name: "View board" }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "2/6" })).toBeVisible();
  await expect(page.frameLocator('iframe[title="Daily puzzle"]').locator(".tile.hit")).toHaveCount(
    5 + [...miss].filter((c, i) => answer[i] === c).length,
  );
});

test("Score tiers and custom scoreLabel render across dialog, landing, and browser on 320px mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const todayN = Number(await page.locator("main[data-puzzle-number]").getAttribute("data-puzzle-number"));
  const otherN = todayN === 3 ? 4 : 3;
  await page.evaluate(
    ([first, second]) => {
      localStorage.setItem(
        "dg:v2:results",
        JSON.stringify({
          [first]: {
            puzzleNumber: first,
            gameId: "test-perfect",
            outcome: "won",
            tries: 1,
            maxTries: 6,
            shareBody: "🐾 🟪🟪🟪🟪🟪",
            scoreLabel: "1 shot · Purrfect!",
            score: 100,
            perfect: true,
            completedAt: "2026-12-16T18:00:00Z",
          },
          [second]: {
            puzzleNumber: second,
            gameId: "time-warp",
            outcome: "lost",
            tries: 1,
            maxTries: 1,
            shareBody: "🐾 11/28 pairs",
            scoreLabel: "11/28 pairs",
            score: 39,
            perfect: false,
            completedAt: "2026-12-16T18:00:00Z",
          },
        }),
      );
    },
    [todayN, otherN] as const,
  );

  await page.reload();
  await expect(page.locator("section.today")).toContainText("Solved · 1 shot · Purrfect!");

  await page.goto(`/play/?n=${todayN}`);
  const purrfectDialog = page.getByRole("dialog");
  await expect(purrfectDialog.getByRole("heading", { name: "Purrfect!" })).toBeVisible();
  await expect(purrfectDialog).toContainText(`#${todayN} · 1 shot · Purrfect!`);
  await expect(purrfectDialog.getByTestId("stat-played")).toHaveText("2");
  await expect(purrfectDialog.getByTestId("stat-purrfects")).toHaveText("1");
  await expect(purrfectDialog.getByTestId("tier-purrfect")).toHaveText("1");
  await expect(purrfectDialog.getByTestId("tier-purrfect")).toHaveClass(/\bcurrent\b/);
  await expect(purrfectDialog.getByTestId("tier-missed")).toHaveText("1");
  const dialogOverflow = await purrfectDialog.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(dialogOverflow).toBe(false);

  await page.goto(`/play/?n=${otherN}`);
  const missedDialog = page.getByRole("dialog");
  await expect(missedDialog.getByRole("heading", { name: "Knocked off the table" })).toBeVisible();
  await expect(missedDialog).toContainText(`#${otherN} · 11/28 pairs`);
  await expect(missedDialog.getByTestId("tier-missed")).toHaveClass(/\bcurrent\b/);

  await page.goto("/games/");
  await expect(page.locator(`.game-row[data-puzzle-number="${todayN}"]`)).toContainText("Won · 1 shot · Purrfect!");
  await expect(page.locator(`.game-row[data-puzzle-number="${otherN}"]`)).toContainText("Knocked off · 11/28 pairs");
  const browserOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(browserOverflow).toBe(false);
});

test("/play/?n= loads a published puzzle and falls back to today for invalid params", async ({ page }) => {
  await page.goto("/");
  const today = await page.locator("[data-puzzle-number]").getAttribute("data-puzzle-number");

  await page.goto("/play/?n=4");
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", "4");
  await expect(page.locator(".puzzle-meta")).toContainText("#4 · Price Check");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");

  await page.goto("/play/?n=0");
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", today!);

  await page.goto("/play/?n=nope");
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", today!);
});

test("all 14 scheduled games are published, while unscheduled future days show 'not ready'", async ({ page, request }) => {
  const catalogRes = await request.get("/cdn/daily/catalog.json");
  expect(catalogRes.ok()).toBe(true);
  const catalog = await catalogRes.json();
  expect(catalog.entries).toHaveLength(14);
  expect(catalog.entries.map((e: { puzzleNumber: number }) => e.puzzleNumber)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));

  const futureRes = await request.get("/cdn/daily/15/manifest.json");
  expect(futureRes.status()).toBe(404);

  await page.goto("/play/?n=15");
  await expect(page.getByText("Puzzle #15's game isn't ready yet.")).toBeVisible();
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Browse all games" })).toBeVisible();
});

test("each new game opens on its how-to-play intro", async ({ page }) => {
  const games: [number, string, string][] = [
    [10, "Tip the Scale", "Weigh"],
    [11, "Pecking Order", "Submit order"],
    [12, "Fat Cat", "Pounce"],
    [13, "Rule Breaker", "Test this tile"],
    [14, "Common Thread", "Pounce"],
  ];
  for (const [n, title, action] of games) {
    await page.goto(`/play/?n=${n}`);
    await expect(page.locator(".puzzle-meta")).toContainText(`#${n} · ${title}`);
    const game = page.frameLocator('iframe[title="Daily puzzle"]');
    await expect(game.getByRole("dialog", { name: `How to play ${title}` })).toBeVisible();
    await game.getByRole("button", { name: "Start" }).click();
    await expect(game.getByRole("button", { name: action, exact: true })).toBeVisible();
    await expect(game.getByRole("button", { name: "▶ How to play" })).toBeVisible();
  }
});

test("a day without its own game shows 'not ready' (via the Next day simulator)", async ({ page }) => {
  await page.route("**/cdn/daily/2/manifest.json", (route) => route.fulfill({ status: 404 }));
  await page.goto("/");
  const main = page.locator("main[data-puzzle-number]");
  const n = Number(await main.getAttribute("data-puzzle-number"));

  await page.getByRole("button", { name: "Next day →" }).click();
  await expect(main).toHaveAttribute("data-puzzle-number", String(n + 1));
  await expect(page.getByRole("status").filter({ hasText: "simulating 1 day ahead" })).toBeVisible();
  // An unpublished day must not repeat Pounce.
  await expect(page.getByRole("heading", { name: "Not ready yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Play", exact: true })).toHaveCount(0);

  await page.goto("/play/");
  await expect(page.getByText("Today's game isn't ready yet.")).toBeVisible();
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Back to real today" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", String(n));
  await expect(page.getByRole("heading", { name: "Pounce" })).toBeVisible();
});

test("game runs in an opaque-origin sandbox", async ({ page }) => {
  await page.goto("/play/");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");
});
