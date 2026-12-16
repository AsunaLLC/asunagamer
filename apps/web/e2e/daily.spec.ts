import { expect, type FrameLocator, test } from "@playwright/test";
import { catalog, entryFor, FROZEN_NOW, queuedGameIds, serveAsToday, TODAY } from "./queue";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

async function guess(game: FrameLocator, word: string) {
  await game.getByRole("textbox", { name: "Your guess" }).fill(word);
  await game.getByRole("button", { name: "Pounce", exact: true }).click();
}

test("landing shows the first game in the queue as today's game", async ({ page, request }) => {
  const first = (await catalog(request)).entries[0]!;
  expect(first.puzzleNumber).toBe(TODAY);
  await page.goto("/");
  const today = page.getByRole("region", { name: first.title });
  await expect(today).toBeVisible();
  await expect(page.getByText(`Today's game by Mewtex · #${TODAY}`)).toBeVisible();
  if (first.tagline) await expect(today).toContainText(first.tagline);
  await today.getByRole("link", { name: "Play" }).click();
  await expect(page).toHaveURL(/\/play\/$/);
  await expect(page.locator(".puzzle-meta")).toContainText(`#${TODAY} · ${first.title}`);
});

test("landing → play → solve → landing shows the result", async ({ page, request }) => {
  // Drive one known game through the daily flow, wherever the queue put it.
  const manifest = await serveAsToday(page, request, "common-thread");
  const answer = (manifest.puzzle as { answer: string }).answer;
  const max = manifest.maxTries;

  await page.goto("/");
  const today = page.getByRole("region", { name: "Common Thread" });
  await expect(today).toBeVisible();
  await today.getByRole("link", { name: "Play" }).click();
  await expect(page).toHaveURL(/\/play\/$/);
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  // A fresh puzzle opens on the how-to-play screen, with its demo and Mewtex's dare.
  await expect(game.getByRole("dialog", { name: "How to play Common Thread" })).toBeVisible();
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.getByText(/^Mewtex:/)).toBeVisible();
  await game.getByRole("button", { name: "Start" }).click();
  await guess(game, "whiskers");
  // Mewtex watches from the top bar and reacts to the guess.
  await expect(page.locator(".watcher-bubble.visible")).not.toBeEmpty();

  // Half-way through: the landing page offers to continue.
  await page.getByRole("link", { name: "Purrhaps" }).click();
  await expect(page.getByRole("region", { name: "Common Thread" }).getByRole("link", { name: "Continue" })).toBeVisible();
  await page.getByRole("link", { name: "Continue" }).click();
  // Resuming skips the intro.
  const resumed = page.frameLocator('iframe[title="Daily puzzle"]');
  await expect(resumed.getByRole("list", { name: "Wrong guesses" })).toContainText("WHISKERS");
  await expect(resumed.getByRole("dialog")).toHaveCount(0);

  await guess(resumed, answer.toLowerCase());
  const results = page.getByRole("dialog").filter({ hasText: `#${TODAY} · Pounced in 2/${max}` });
  await expect(results).toBeVisible();
  await expect(results.getByRole("heading", { name: "You landed it!" })).toBeVisible();
  await expect(results.getByRole("heading", { name: "Score tiers" })).toBeVisible();
  await expect(results.getByTestId("stat-played")).toHaveText("1");
  await expect(results.getByTestId("stat-purrfects")).toHaveText("0");
  await expect(results.getByTestId("tier-great")).toHaveText("1");
  await expect(results.getByTestId("tier-great")).toHaveClass(/\bcurrent\b/);

  await page.goto("/");
  const solved = page.getByRole("region", { name: "Common Thread" });
  await expect(solved).toContainText(`Solved · Pounced in 2/${max}`);
  await expect(solved.getByRole("button", { name: "Share" })).toBeVisible();
  await expect(solved).toContainText("Next pounce in");

  // The result survives a reload, and View board reopens the finished game.
  await page.reload();
  await expect(page.getByRole("region", { name: "Common Thread" })).toContainText(`Solved · Pounced in 2/${max}`);
  await page.getByRole("link", { name: "View board" }).click();
  await expect(page.getByRole("dialog").filter({ hasText: `2/${max}` })).toBeVisible();
  // The finished board shows the miss and the revealed answer.
  const board = page.frameLocator('iframe[title="Daily puzzle"]').locator("body");
  await expect(board).toContainText("WHISKERS");
  await expect(board).toContainText(answer.toUpperCase());
});

test("Score tiers and custom scoreLabel render across dialog, landing, and browser on 320px mobile", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const todayN = Number(await page.locator("main[data-puzzle-number]").getAttribute("data-puzzle-number"));
  const otherN = todayN === 3 ? 4 : 3;
  // Results must belong to the game the queue put on each day, or the host drops them as stale.
  const { entries } = await catalog(request);
  const gameAt = (n: number) => entries.find((e) => e.puzzleNumber === n)!.game.id;
  const longLabel = "80-char label: landed cleanly with plenty of room to wrap at 320px width ok!";
  await page.evaluate(
    ([first, second, firstGame, secondGame, label]) => {
      localStorage.setItem(
        "dg:v2:results",
        JSON.stringify({
          [first]: {
            puzzleNumber: first,
            gameId: firstGame,
            outcome: "won",
            tries: 1,
            maxTries: 6,
            shareBody: "🐾 🟪🟪🟪🟪🟪",
            scoreLabel: label,
            score: 100,
            perfect: true,
            completedAt: "2026-12-16T18:00:00Z",
          },
          [second]: {
            puzzleNumber: second,
            gameId: secondGame,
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
    [todayN, otherN, gameAt(todayN), gameAt(otherN), longLabel] as const,
  );

  await page.reload();
  await expect(page.locator("section.today")).toContainText(`Solved · ${longLabel}`);

  await page.goto(`/play/?n=${todayN}`);
  const purrfectDialog = page.getByRole("dialog");
  await expect(purrfectDialog.getByRole("heading", { name: "Purrfect!" })).toBeVisible();
  await expect(purrfectDialog).toContainText(`#${todayN} · ${longLabel}`);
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
  await expect(page.locator(`.game-row[data-puzzle-number="${todayN}"]`)).toContainText(`Won · ${longLabel}`);
  await expect(page.locator(`.game-row[data-puzzle-number="${otherN}"]`)).toContainText("Knocked off · 11/28 pairs");
  const browserOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(browserOverflow).toBe(false);
});

test("stale results from a game that used to sit on a day are ignored", async ({ page }) => {
  // A different game finished today's number before the queue shifted.
  await page.addInitScript((n) => {
    if (localStorage.getItem("dg:v2:game:" + n)) return;
    const stale = { puzzleNumber: n, gameId: "retired-game", outcome: "won", tries: 2, maxTries: 6, shareBody: "", completedAt: "2026-12-16T10:00:00Z" };
    localStorage.setItem("dg:v2:results", JSON.stringify({ [n]: stale }));
    localStorage.setItem("dg:v2:state:" + n, JSON.stringify({ guesses: ["crane", "chalk"] }));
  }, TODAY);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Play", exact: true })).toBeVisible();
  await expect(page.locator(".today")).not.toContainText("Solved");
  await page.getByText("Stats & history").click();
  await expect(page.locator(".history")).toContainText("Retired Game");
  await expect(page.getByTestId("stat-streak")).toHaveText("0");
  await page.goto("/play/");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("/play/?n= loads a published puzzle and falls back to today for invalid params", async ({ page, request }) => {
  await page.goto("/");
  const today = await page.locator("[data-puzzle-number]").getAttribute("data-puzzle-number");
  const n = (await entryFor(request, "price-check"))!.puzzleNumber;

  await page.goto(`/play/?n=${n}`);
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", String(n));
  await expect(page.locator(".puzzle-meta")).toContainText(`#${n} · Price Check`);
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");

  await page.goto("/play/?n=0");
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", today!);

  await page.goto("/play/?n=nope");
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", today!);
});

test("every queued game is published on consecutive days, and later days show 'not ready'", async ({ page, request }) => {
  const queued = queuedGameIds();
  const { entries } = await catalog(request);
  expect(entries.map((e) => e.game.id).sort()).toEqual([...queued].sort());
  expect(entries.map((e) => e.puzzleNumber)).toEqual(queued.map((_, i) => i + 1));

  const next = queued.length + 1;
  const futureRes = await request.get(`/cdn/daily/${next}/manifest.json`);
  expect(futureRes.status()).toBe(404);

  await page.goto(`/play/?n=${next}`);
  await expect(page.getByText(`Puzzle #${next}'s game isn't ready yet.`)).toBeVisible();
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Browse all games" })).toBeVisible();
});

test("each new game opens on its how-to-play intro", async ({ page, request }) => {
  const games: [string, string, string][] = [
    ["tip-the-scale", "Tip the Scale", "Weigh"],
    ["pecking-order", "Pecking Order", "Submit order"],
    ["fat-cat", "Fat Cat", "Pounce"],
    ["rule-breaker", "Rule Breaker", "Test this tile"],
    ["common-thread", "Common Thread", "Pounce"],
    ["catwalk", "Catwalk", "Send the cat"],
  ];
  for (const [id, title, action] of games) {
    const n = (await entryFor(request, id))!.puzzleNumber;
    await page.goto(`/play/?n=${n}`);
    await expect(page.locator(".puzzle-meta")).toContainText(`#${n} · ${title}`);
    const game = page.frameLocator('iframe[title="Daily puzzle"]');
    await expect(game.getByRole("dialog", { name: `How to play ${title}` })).toBeVisible();
    await game.getByRole("button", { name: "Start" }).click();
    await expect(game.getByRole("button", { name: action, exact: true })).toBeVisible();
    await expect(game.getByRole("button", { name: "How to play", exact: true })).toBeVisible();
  }
});

test("a day without its own game shows 'not ready' (via the Next day simulator)", async ({ page, request }) => {
  const first = (await catalog(request)).entries[0]!;
  await page.route(`**/cdn/daily/${TODAY + 1}/manifest.json`, (route) => route.fulfill({ status: 404 }));
  await page.goto("/");
  const main = page.locator("main[data-puzzle-number]");
  const n = Number(await main.getAttribute("data-puzzle-number"));

  await page.getByRole("button", { name: "Next day →" }).click();
  await expect(main).toHaveAttribute("data-puzzle-number", String(n + 1));
  await expect(page.getByRole("status").filter({ hasText: "simulating 1 day ahead" })).toBeVisible();
  // An unpublished day must not repeat today's game.
  await expect(page.getByRole("heading", { name: "Not ready yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Play", exact: true })).toHaveCount(0);

  await page.goto("/play/");
  await expect(page.getByText("Today's game isn't ready yet.")).toBeVisible();
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Back to real today" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", String(n));
  await expect(page.getByRole("heading", { name: first.title })).toBeVisible();
});

test("game runs in an opaque-origin sandbox", async ({ page }) => {
  await page.goto("/play/");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");
});
