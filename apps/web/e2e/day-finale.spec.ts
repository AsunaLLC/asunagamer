import { type FrameLocator } from "@playwright/test";
import { axeViolations } from "./axe";
import { expect, test } from "./fixtures";
import { finished, FROZEN_NOW, serveDayAsToday, TODAY } from "./queue";
import { results } from "./results";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

async function solveThreads(game: FrameLocator, answers: string[]) {
  for (const [i, answer] of answers.entries()) {
    await game.getByRole("textbox", { name: "Your guess" }).fill(answer.toLowerCase());
    await game.getByRole("button", { name: "Guess", exact: true }).click();
    if (i < answers.length - 1) await game.getByRole("button", { name: "Next word", exact: true }).click();
  }
}

test("finishing the day's last puzzle opens Mewtex's Verdict in place of its results", async ({ page, request, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const puzzles = await serveDayAsToday(page, request, "common-thread", 3);
  const [one, two, three] = puzzles;
  const seed = [one!, two!].map((p) =>
    finished(TODAY, p.slot, p.game.id, { score: 80, perfect: false, ...(p.puzzleId !== p.game.id ? { puzzleId: p.puzzleId } : {}) }),
  );
  await page.addInitScript((rs) => {
    if (window !== window.top) return;
    if (localStorage.getItem("dg:v3:results")) return;
    localStorage.setItem("dg:v3:results", JSON.stringify(Object.fromEntries(rs.map((r) => [r.puzzleId ?? r.gameId, r]))));
  }, seed);

  await page.goto("/play/?p=3");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: "Start" }).click();
  await solveThreads(game, (three!.puzzle as { rounds: { answer: string }[] }).rounds.map((r) => r.answer));

  // 80 + 80 + 100 = 260: over Mewtex's line of 200.
  const finale = page.getByRole("dialog", { name: "You beat Mewtex" });
  await expect(finale).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  const games = finale.getByRole("list", { name: "Today's puzzles" }).getByRole("listitem");
  await expect(games).toHaveCount(3);
  await expect(games.nth(0)).toContainText(one!.title);
  await expect(games.nth(2)).toContainText(three!.title);
  await expect(games.nth(2)).toContainText("Purrfect");
  await expect(finale.getByTestId("purr-meter").getByRole("meter")).toHaveAttribute("aria-valuenow", "260");
  await expect(finale.getByTestId("day-finale-streaks")).toHaveText("1-day streak");

  // Share sends the day's card, the same as the bar's Share score.
  await finale.getByRole("button", { name: "Share day" }).click();
  await expect(finale.getByRole("button", { name: "Copied!" })).toBeVisible();
  const shared = await page.evaluate(() => navigator.clipboard.readText());
  expect(shared).toMatch(/^Purrhaps #\d+ · 260\/300\n🟩🟩🟩🟩🟩🟩🐱🟩🟩⬜\n/);
  expect(shared).toContain("\nBeat Mewtex by 60\n");
  expect(await axeViolations(page, { exclude: ["iframe"] })).toEqual([]);

  // Closing lands on the last puzzle's results, which can reopen the verdict without replaying it.
  await finale.getByRole("button", { name: "See puzzle 3" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const sheet = results(page);
  await expect(sheet).toBeFocused();
  await sheet.getByRole("button", { name: "See your day" }).click();
  await expect(finale).toBeVisible();
  await expect(finale).not.toHaveAttribute("data-play");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // A reload reopens the finished puzzle on its results, not on the verdict.
  await page.reload();
  await expect(results(page).getByRole("button", { name: "See your day" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a day short of Mewtex's line ends with Mewtex winning", async ({ page, request }) => {
  const puzzles = await serveDayAsToday(page, request, "common-thread", 3);
  const [one, two, three] = puzzles;
  const seed = [one!, two!].map((p) =>
    finished(TODAY, p.slot, p.game.id, { outcome: "lost", tries: 6, maxTries: 6, score: 0, perfect: false, ...(p.puzzleId !== p.game.id ? { puzzleId: p.puzzleId } : {}) }),
  );
  await page.addInitScript((rs) => {
    if (window !== window.top) return;
    if (localStorage.getItem("dg:v3:results")) return;
    localStorage.setItem("dg:v3:results", JSON.stringify(Object.fromEntries(rs.map((r) => [r.puzzleId ?? r.gameId, r]))));
  }, seed);
  await page.emulateMedia({ reducedMotion: "reduce" });

  await page.goto("/play/?p=3");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: "Start" }).click();
  await solveThreads(game, (three!.puzzle as { rounds: { answer: string }[] }).rounds.map((r) => r.answer));

  const finale = page.getByRole("dialog", { name: "Mewtex wins" });
  await expect(finale).toBeVisible();
  await expect(finale).toHaveAttribute("data-verdict", "short");
  await expect(finale.getByTestId("purr-meter-status")).toHaveText("100 short of Mewtex");
  // No beat-Mewtex run on a day Mewtex won.
  await expect(finale.getByTestId("day-finale-streaks")).toHaveText("1-day streak");
});
