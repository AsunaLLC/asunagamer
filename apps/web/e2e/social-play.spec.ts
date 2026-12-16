import { expect, type Page, test } from "@playwright/test";
import { serveAsToday } from "./queue";
import { sharedBody, sharedText } from "./share";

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
  await page.getByRole("button", { name: invite ? "Share invite" : "Share", exact: true }).tap();
  const text = await page.evaluate(() => sessionStorage.getItem("shared"));
  if (!invite) expect(text).toContain("🟪");
  const link = text?.split("\n").at(-1);
  expect(link).toContain(`${new URL(page.url()).origin}/#${invite ? "invite" : "challenge"}=`);
  return link!;
}

async function solve(page: Page, guesses: string[]) {
  await page.getByRole("link", { name: "Play", exact: true }).tap();
  const game = page.frameLocator("iframe");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  for (const word of guesses) {
    await game.getByRole("textbox", { name: "Your guess" }).fill(word);
    await game.getByRole("button", { name: "Pounce", exact: true }).tap();
  }
  await expect(page.getByRole("dialog")).toContainText(`#1 · Pounced in ${guesses.length}/`);
}

test("custom cards reach the share sheet; rejected cards visibly fall back to the score and challenge", async ({ page, request }) => {
  const { game, maxTries } = await serveAsToday(page, request, "common-thread");
  await page.clock.setFixedTime(new Date("2026-12-16T18:00:00Z"));
  await page.goto("/");
  const result = {
    puzzleNumber: 1, gameId: game.id, outcome: "won", tries: 2, maxTries,
    completedAt: "2026-12-16T15:00:00.000Z", shareBody: "Patents granted: 4/5.\n\nThe cat kept the blueprints!",
  };
  async function loadCard(shareBody: string) {
    await page.evaluate((r) => localStorage.setItem("dg:v3:results", JSON.stringify({ [r.gameId]: r })), { ...result, shareBody });
    await page.reload();
    await page.getByRole("button", { name: "Share", exact: true }).waitFor();
  }
  await loadCard(result.shareBody);
  expect(await sharedBody(page)).toBe(result.shareBody);

  await loadCard("Do not forward https://example.org/");
  await expect(page.getByText(/Full card unavailable/)).toBeVisible();
  await page.getByRole("link", { name: "View result" }).tap();
  await expect(page.getByRole("dialog")).toContainText("Full card unavailable");
  const text = await sharedText(page);
  expect(text?.split("\n\n")).toEqual([`Purrhaps #1 · Common Thread · 2/${maxTries}`, expect.stringContaining("/#challenge=")]);
  expect(text).not.toContain("example.org");
});

test("mobile friends exchange challenges and invites without revealing today's scores early", async ({ page, browser, request }) => {
  const other = await browser.newPage({ ...mobile, timezoneId: "Asia/Tokyo" });
  const { puzzle, maxTries } = await serveAsToday(page, request, "common-thread");
  await serveAsToday(other, request, "common-thread");
  const { answer } = puzzle as { answer: string };
  await setup(page, "River");
  await setup(other, "Sky");
  await solve(page, [answer]);
  const challenge = await share(page);
  await other.goto(challenge);
  const board = other.getByRole("region", { name: "Social play" });
  await expect(board).toContainText("River challenged you");
  await board.getByRole("button", { name: "Add friend" }).tap();
  await other.reload();
  await expect(board).toContainText("Finish today’s puzzle to reveal scores and ranks.");
  await expect(board).not.toContainText(`1/${maxTries}`);
  await expect(board.locator("ol b")).toHaveCount(0);

  await solve(other, [answer === "slate" ? "crane" : "slate", answer]);
  await expect(other.getByRole("region", { name: "Challenge results" })).toContainText(`They won · You 2/${maxTries} vs. them 1/${maxTries}`);
  await other.goto("/");
  await expect(board.getByRole("listitem").first()).toContainText("River");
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
  await expect(board.getByRole("listitem")).toHaveCount(2);
  await page.goto(await share(other, true));
  await page.getByRole("button", { name: "Add to group" }).tap();
  const standings = page.getByRole("region", { name: "Social play" }).getByRole("listitem");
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
  await expect(board).toContainText("Your record: 0 won · 1 lost · 0 tied");
  await other.close();
});
