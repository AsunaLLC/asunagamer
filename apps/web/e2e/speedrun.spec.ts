import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import {
  type PlaytestCatalog,
  playtestCatalogPath,
  type PlaytestGame,
  type PlaytestManifest,
  playtestManifestPath,
} from "@purrhaps/core";
import { FROZEN_NOW } from "./queue";

const EMOJI = /\p{Extended_Pictographic}/u;

test.use({ viewport: { width: 320, height: 560 }, permissions: ["clipboard-read", "clipboard-write"] });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

/** Run the speedrun over just these games (from the real playtest catalog), in this order. */
async function serveRun(page: Page, ids: string[]) {
  const real = (await (await page.request.get(`/cdn/${playtestCatalogPath()}`)).json()) as PlaytestCatalog;
  const games = ids.map((id) => real.games.find((g) => g.game.id === id)!);
  await page.route(`**/cdn/${playtestCatalogPath()}`, (route) => route.fulfill({ json: { ...real, games } }));
  return games;
}

async function levelPuzzle<P>(page: Page, game: PlaytestGame, level = 0): Promise<P> {
  const manifest = (await (await page.request.get(`/cdn/${playtestManifestPath(game.levels[level]!.puzzleNumber)}`)).json()) as PlaytestManifest;
  return manifest.puzzle.puzzle as P;
}

async function startGame(frame: FrameLocator, title: string) {
  await expect(frame.getByRole("dialog", { name: `How to play ${title}` })).toBeVisible({ timeout: 10_000 });
  await frame.getByRole("button", { name: "Start" }).click();
}

test("speedrun plays two games back to back with Keep by default, a level switch, feedback and a report", async ({ page }) => {
  const [thread, curiosity] = await serveRun(page, ["common-thread", "curiosity"]);
  const posts: { kind: string; gameId?: string; run: { entries: Record<string, { feedback?: { verdict: string } }> } }[] = [];
  await page.route("**/__speedrun/status", (route) =>
    route.fulfill({ json: { ok: true, file: "/repo/.speedrun/feedback.json", markdown: "/repo/.speedrun/feedback.md" } }),
  );
  await page.route("**/__speedrun/feedback", async (route) => {
    posts.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true } });
  });

  await page.goto("/speedrun/");
  await expect(page.getByRole("heading", { name: "Speedrun" })).toBeVisible();
  await expect(page.getByText("Feedback saves to /repo/.speedrun/feedback.json on this computer.")).toBeVisible();
  await page.getByRole("button", { name: "Start speedrun" }).click();

  // Game 1: a real intro, a real result, scored by the host.
  const main = page.locator("main");
  await expect(page.getByLabel("Game 1 of 2")).toHaveText("1 / 2");
  await expect(main).toHaveAttribute("data-speedrun-game", "common-thread");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await startGame(game, thread!.title);
  const { answer } = await levelPuzzle<{ answer: string }>(page, thread!);
  await game.getByRole("textbox", { name: "Your guess" }).fill(answer.toLowerCase());
  await game.getByRole("button", { name: "Pounce", exact: true }).click();
  // The shared results sheet: tier, 0-100 score and the game's own line, with Keep as the one-tap action.
  const sheet = page.getByRole("region", { name: "Results" });
  await expect(sheet.getByRole("button", { name: /^Hide results: Purrfect 100 / })).toHaveAttribute("aria-expanded", "true");
  await expect(sheet.getByRole("button", { name: "Keep, next" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Something off" })).toHaveAttribute("aria-expanded", "false");
  await expect(sheet.getByRole("region", { name: "What's off" })).toHaveCount(0);

  // Another level is a fresh board; the finished one keeps its result.
  await page.getByRole("button", { name: /^Level 1 of \d+\. Switch level$/ }).click();
  const levels = page.getByRole("dialog", { name: `${thread!.title} levels` });
  await levels.getByRole("button", { name: new RegExp(`^Level 2: ${thread!.levels[1]!.name}`) }).click();
  await expect(main).toHaveAttribute("data-speedrun-level", thread!.levels[1]!.id);
  await expect(sheet).toHaveCount(0);
  await expect(game.getByRole("dialog", { name: `How to play ${thread!.title}` })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: /^Level 2 of \d+\. Switch level$/ }).click();
  await expect(levels.getByRole("button", { name: /^Level 1: / })).toContainText("Purrfect 100");
  await levels.getByRole("button", { name: /^Level 1: / }).click();
  await expect(sheet.getByRole("button", { name: /^Show results: Purrfect 100 / })).toBeVisible();

  // One tap keeps it and moves on.
  await sheet.getByRole("button", { name: "Keep, next" }).click();
  await expect(page.getByLabel("Game 2 of 2")).toHaveText("2 / 2");
  await expect(main).toHaveAttribute("data-speedrun-game", "curiosity");
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0]).toMatchObject({ kind: "response", gameId: "common-thread" });
  expect(posts[0]!.run.entries["common-thread"]!.feedback!.verdict).toBe("keep");

  // Game 2, then say what's off.
  await startGame(game, curiosity!.title);
  const who = (await levelPuzzle<{ answer: string }>(page, curiosity!)).answer;
  const input = game.getByRole("combobox", { name: "Who is in the file?" });
  await input.fill(who.slice(0, 5));
  await game.getByRole("option", { name: who }).click();
  await game.getByRole("button", { name: "Pounce", exact: true }).click();
  await expect(sheet.getByRole("button", { name: /^Hide results: / })).toBeVisible();
  await sheet.getByRole("button", { name: "Something off" }).click();
  const form = sheet.getByRole("region", { name: "What's off" });
  for (const chip of ["Not fun", "Confusing rules", "Too easy", "Too hard", "Bugs or controls", "Feels like a clone", "Too long"]) {
    await expect(form.getByRole("checkbox", { name: chip })).toBeVisible();
  }
  await form.getByRole("checkbox", { name: "Too easy" }).check();
  await form.getByRole("radio", { name: "Cut the game" }).check();
  await form.getByRole("textbox", { name: "Note (optional)" }).fill("Over in one pounce.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await sheet.getByRole("button", { name: "Save, finish" }).click();

  // The end screen and the report.
  await expect(page.getByRole("heading", { name: "Speedrun done" })).toBeVisible();
  await expect(page.getByTestId("speedrun-tally")).toHaveText("1 keep · 0 fix · 1 cut · 0 skipped · 0 to go");
  await expect(page.locator('.speedrun-row[data-game="curiosity"]')).toContainText("Cut: Too easy");
  await expect(page.locator('.speedrun-row[data-game="curiosity"]')).toContainText("Over in one pounce.");
  await expect.poll(() => posts.map((p) => `${p.kind}:${p.gameId ?? ""}`)).toEqual(["response:common-thread", "response:curiosity", "report:"]);
  await expect(page.getByText("Report saved to /repo/.speedrun/feedback.md")).toBeVisible();

  await page.getByRole("button", { name: "Copy report" }).click();
  await expect(page.getByRole("button", { name: "Copied!" })).toBeVisible();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  expect(report).toContain("2 games: 1 keep, 0 fix, 1 cut · 2 played, 0 skipped, 0 not reached");
  expect(report).toContain(`### ${curiosity!.title} (curiosity ${curiosity!.game.version}): Cut`);
  expect(report).toContain("- Problems: Too easy\n- Note: Over in one pounce.");
  expect(report).toMatch(new RegExp(`\\| 1 \\| ${thread!.title} \\| ${thread!.levels[0]!.name} \\(fresh\\) \\| Purrfect 100 · [^|]+ \\| Keep \\|`));
  expect(report).toMatch(new RegExp(`\\| 2 \\| ${curiosity!.title} \\| .+ \\| Cut: Too easy \\|`));
  expect(await page.locator("main").innerText()).not.toMatch(EMOJI);

  // The player's real history is untouched.
  const keys = await page.evaluate(() => Object.keys(localStorage));
  expect(keys.filter((k) => k.startsWith("dg:"))).toEqual([]);
  expect(keys).toContain("purrhaps:speedrun:v1:run");
});

test("without the speedrun server the run stays on the device, skips are recorded and Reset starts over", async ({ page }) => {
  const [thread] = await serveRun(page, ["common-thread", "curiosity"]);
  await page.goto("/speedrun/");
  await expect(page.getByText(/No speedrun server here/)).toBeVisible();
  await page.getByRole("button", { name: "Start speedrun" }).click();

  await page.getByRole("button", { name: "Skip", exact: true }).click();
  const sheet = page.getByRole("region", { name: "Skip feedback" });
  await expect(sheet).toContainText(`Skipping ${thread!.title}`);
  await sheet.getByRole("button", { name: "Back to game" }).click();
  await expect(sheet).toHaveCount(0);
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await sheet.getByRole("button", { name: "Skip, next" }).click();
  await expect(page.getByLabel("Game 2 of 2")).toBeVisible();

  // A reload resumes the run where it was.
  await page.reload();
  await expect(page.locator("main")).toHaveAttribute("data-speedrun-game", "curiosity");
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await sheet.getByRole("button", { name: "Skip, finish" }).click();
  await expect(page.getByTestId("speedrun-tally")).toHaveText("0 keep · 0 fix · 0 cut · 2 skipped · 0 to go");
  await expect(page.getByText("Saved on this device: copy the report to share it.")).toBeVisible();

  await page.getByRole("button", { name: "Reset run" }).click();
  await page.getByRole("button", { name: "Tap again to reset" }).click();
  await expect(page.getByRole("button", { name: "Start speedrun" })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("purrhaps:speedrun:")))).toEqual([]);
});
