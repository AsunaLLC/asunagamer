import { expect, type Page, test } from "@playwright/test";
import type { SlotManifest } from "@purrhaps/core";
import { manifest, serveAsToday, TODAY } from "./queue";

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

async function solve(page: Page, guesses: string[]) {
  await page.getByRole("link", { name: "Play", exact: true }).tap();
  const game = page.frameLocator("iframe");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  for (const word of guesses) {
    await game.getByRole("textbox", { name: "Your guess" }).fill(word);
    await game.getByRole("button", { name: "Pounce", exact: true }).tap();
  }
  await expect(page.getByRole("dialog")).toContainText(`#1 · Common Thread · Pounced in ${guesses.length}/`);
}

test("mobile friends exchange challenges and invites without revealing today's scores early", async ({ page, browser, request }) => {
  const other = await browser.newPage({ ...mobile, timezoneId: "Asia/Tokyo" });
  const { puzzle, maxTries } = await serveAsToday(page, request, "common-thread");
  await serveAsToday(other, request, "common-thread");
  // serveAsToday keeps today's other two puzzles after Common Thread.
  const rest = (await manifest(request, TODAY)).puzzles.filter((p) => p.game.id !== "common-thread").slice(0, 2);
  const { answer } = puzzle as { answer: string };
  await setup(page, "River");
  await setup(other, "Sky");
  await solve(page, [answer]);
  await finishRest(page, rest);
  const challenge = await share(page);
  await other.goto(challenge);
  const board = other.getByRole("region", { name: "Social play" });
  await expect(board).toContainText("River challenged you");
  await board.getByRole("button", { name: "Add friend" }).tap();
  await other.reload();
  await expect(board).toContainText("Finish Common Thread to compare scores.");
  await expect(board).toContainText("Finish one of today’s puzzles to reveal scores and ranks.");
  await expect(board).not.toContainText(`1/${maxTries}`);
  await expect(board.locator("ol b")).toHaveCount(0);

  await solve(other, [answer === "slate" ? "crane" : "slate", answer]);
  await expect(other.getByRole("region", { name: "Challenge results" })).toContainText(`Common Thread: They won · You 2/${maxTries} vs. them 1/${maxTries}`);
  await other.goto("/");
  await expect(board.getByRole("listitem").first()).toContainText("River");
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
  await board.getByRole("button", { name: "Join group" }).tap();
  // One standings list per finished puzzle, each with Sky and River.
  await expect(board.getByRole("list").first().getByRole("listitem")).toHaveCount(2);
  await page.goto(await share(other, true));
  await page.getByRole("button", { name: "Add to group" }).tap();
  const standings = page.getByRole("region", { name: "Social play" }).getByRole("list").first().getByRole("listitem");
  await expect(standings.first()).toContainText(new RegExp(`1\\s*You\\s*1/${maxTries}`));
  await expect(standings.last()).toContainText(new RegExp(`2\\s*Sky\\s*2/${maxTries}`));
  await expect(page.locator("body")).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  await other.getByRole("button", { name: "Next day →" }).tap();
  await expect(other.getByRole("region", { name: "Yesterday" })).toContainText("Common Thread");
  await other.goto(challenge);
  await expect(board).toContainText("Challenge #1 expired");
  await expect(board.locator("ol b")).toHaveCount(0);
  await board.getByText("Head-to-head with River").tap();
  await expect(board).toContainText("Your record: 0 won · 1 lost · 2 tied");
  await other.close();
});
