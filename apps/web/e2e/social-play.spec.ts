import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { SlotManifest } from "@purrhaps/core";
import { manifest, serveAsToday, TODAY } from "./queue";
import { results } from "./results";
import { sharedText } from "./share";

const mobile = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true };
test.use(mobile);

async function setup(page: Page, name: string) {
  await page.clock.setFixedTime(new Date("2026-12-16T18:00:00Z"));
  // Capture the text passed to the OS share sheet, not a hand-crafted URL.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: async ({ text }: ShareData) => { if (text) sessionStorage.setItem("shared", text); },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Profile$/ }).tap();
  await page.getByLabel("Display name").fill(`${name}🐾`);
  await expect(page.getByLabel("Display name")).toHaveValue(name);
  await page.getByRole("radio", { name: name === "River" ? "Tuxedo" : "Silver tabby" }).check();
  await page.getByRole("button", { name: "Save profile" }).tap();
}

async function share(page: Page, invite = false) {
  await page.evaluate(() => sessionStorage.removeItem("shared"));
  await page.getByRole("button", { name: invite ? "Share invite" : "Share all 3", exact: true }).tap();
  const text = await page.evaluate(() => sessionStorage.getItem("shared"));
  if (!invite) expect(text).toContain("🟪");
  const link = text?.split("\n").at(-1);
  expect(link).toContain(`${new URL(page.url()).origin}/#${invite ? "invite" : "challenge"}=`);
  return link!;
}

/** Finish today's other two puzzles (as if played), so the day can be shared. */
async function finishRest(page: Page, rest: readonly SlotManifest[]) {
  await page.evaluate(({ rest, n }) => {
    const results = JSON.parse(localStorage.getItem("dg:v3:results") ?? "{}");
    rest.forEach((p, i) => {
      results[p.puzzleId] = {
        puzzleNumber: n, slot: i + 2, gameId: p.game.id, outcome: "won", tries: 1, maxTries: p.maxTries,
        shareBody: "🐾", completedAt: "2026-12-16T18:00:00Z",
      };
    });
    localStorage.setItem("dg:v3:results", JSON.stringify(results));
  }, { rest: rest.map(({ puzzleId, game, maxTries }) => ({ puzzleId, game, maxTries })), n: TODAY });
  await page.goto("/");
}

/** Common Thread: any wrong guesses first, then each of the day's words, with Next word in between. */
async function solve(page: Page, answers: string[], misses: string[] = []) {
  await page.getByRole("link", { name: "Play", exact: true }).tap();
  const game = page.frameLocator("iframe");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  for (const [i, word] of [...misses, ...answers].entries()) {
    await game.getByRole("textbox", { name: "Your guess" }).fill(word);
    await game.getByRole("button", { name: "Guess", exact: true }).tap();
    const solvedWord = i - misses.length;
    if (solvedWord >= 0 && solvedWord < answers.length - 1) await game.getByRole("button", { name: "Next word", exact: true }).tap();
  }
  await expect(results(page)).toContainText(`${misses.length ? 280 : 300}/300 points`);
}

test("custom cards reach the share sheet; rejected cards visibly fall back to the score and challenge", async ({ page, request }) => {
  const slot = await serveAsToday(page, request, "common-thread");
  const rest = (await manifest(request, TODAY)).puzzles.filter((p) => p.game.id !== "common-thread").slice(0, 2);
  await page.clock.setFixedTime(new Date("2026-12-16T18:00:00Z"));
  await page.goto("/");
  const result = {
    puzzleNumber: TODAY, gameId: slot.game.id, outcome: "won", tries: 2, maxTries: slot.maxTries,
    completedAt: "2026-12-16T15:00:00.000Z", shareBody: "Patents granted: 4/5.\n\nThe cat kept the blueprints!",
  };
  async function loadCard(shareBody: string) {
    await page.evaluate(
      ([id, r]) => localStorage.setItem("dg:v3:results", JSON.stringify({ [id]: r })),
      [slot.puzzleId, { ...result, shareBody }] as const,
    );
    await finishRest(page, rest);
    await page.getByRole("button", { name: "Share all 3", exact: true }).waitFor();
  }
  await loadCard(result.shareBody);
  // Multi-paragraph cards survive whole inside the day card.
  expect(await sharedText(page)).toContain(`1. Common Thread · Solved in 2/${slot.maxTries}\n${result.shareBody}\n\n2. `);

  await loadCard("Do not forward https://example.org/");
  await expect(page.getByText(/full card is unavailable/)).toBeVisible();
  const text = await sharedText(page);
  expect(text).toContain(`1. Common Thread · Solved in 2/${slot.maxTries}\n\n2. `);
  expect(text).toMatch(/\/#challenge=[\w-]+$/);
  expect(text).not.toContain("example.org");
});

test("mobile friends exchange challenges and invites without revealing today's scores early", async ({ page, browser, request }) => {
  const other = await browser.newPage({ ...mobile, timezoneId: "Asia/Tokyo" });
  const { puzzle, maxTries } = await serveAsToday(page, request, "common-thread");
  await serveAsToday(other, request, "common-thread");
  // serveAsToday keeps today's other two puzzles after Common Thread.
  const rest = (await manifest(request, TODAY)).puzzles.filter((p) => p.game.id !== "common-thread").slice(0, 2);
  const answers = (puzzle as { rounds: { answer: string }[] }).rounds.map((r) => r.answer);
  await setup(page, "River");
  await setup(other, "Sky");
  await solve(page, answers);
  await finishRest(page, rest);
  const challenge = await share(page);
  await other.goto(challenge);
  const board = other.getByRole("region", { name: "Social play" });
  await expect(board).toContainText("River challenged you");
  await expect(board.locator('[data-avatar="tuxedo"]')).toBeVisible();
  await board.getByRole("button", { name: "Add friend" }).tap();
  await other.reload();
  await expect(board).toContainText("Finish Common Thread to compare scores.");
  await expect(board).toContainText("Finish one of today’s puzzles to reveal scores and ranks.");
  await expect(board).not.toContainText(`3/${maxTries}`);
  await expect(board.locator("ol b")).toHaveCount(0);

  await solve(other, answers, ["whiskers"]);
  await expect(other.getByRole("region", { name: "Challenge results" })).toContainText(`Common Thread: They won · You 4/${maxTries} vs. them 3/${maxTries}`);
  await other.goto("/");
  await expect(board.getByRole("listitem").first()).toContainText("River");
  await expect(board.getByRole("listitem").first().locator(".avatar")).toHaveAttribute("data-avatar", "tuxedo");
  await finishRest(other, rest);
  const reply = await share(other);
  await page.goto(reply);
  await expect(page.getByText("You won", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add friend" }).tap();
  await page.getByRole("button", { name: "New group" }).tap();
  await page.getByLabel("Group name").fill("Cat club🏳️‍🌈");
  await expect(page.getByLabel("Group name")).toHaveValue("Cat club");
  await page.getByRole("button", { name: "Create", exact: true }).tap();
  await other.goto(await share(page, true));
  await expect(board).toContainText("River invited you to Cat club");
  await expect(board.getByText("River invited you to Cat club").locator("..").locator(".avatar")).toHaveAttribute("data-avatar", "tuxedo");
  await board.getByRole("button", { name: "Join group" }).tap();
  // One standings list per finished puzzle, each with Sky and River.
  await expect(board.getByRole("list").first().getByRole("listitem")).toHaveCount(2);
  await page.goto(await share(other, true));
  await page.getByRole("button", { name: "Add to group" }).tap();
  const standings = page.getByRole("region", { name: "Social play" }).getByRole("list").first().getByRole("listitem");
  await expect(standings.first()).toContainText(new RegExp(`1\\s*You\\s*3/${maxTries}`));
  await expect(standings.last()).toContainText(new RegExp(`2\\s*Sky\\s*4/${maxTries}`));
  await expect(page.locator("body")).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  // The next day in Seattle.
  await other.clock.setFixedTime(new Date("2026-12-17T18:00:00Z"));
  await other.goto("/");
  await expect(other.getByRole("region", { name: "Yesterday" })).toContainText("Common Thread");
  await other.goto(challenge);
  await expect(board).toContainText("Challenge #1 expired");
  await expect(board.locator("ol b")).toHaveCount(0);
  await expect(board.getByRole("region", { name: "Head-to-head with River" })).toBeVisible();
  await expect(board).toContainText("Your record: 0 won · 1 lost · 2 tied");
  await other.close();
});
