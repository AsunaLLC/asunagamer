import { expect, type Page, test } from "@playwright/test";
import { type PlaytestCatalog, playtestCatalogPath, type PlaytestGame } from "@purrhaps/core";
import { PROTOCOL, PROTOCOL_VERSION } from "@purrhaps/sdk";
import { FROZEN_NOW } from "./queue";

const EMOJI = /\p{Extended_Pictographic}/u;

test.use({ viewport: { width: 320, height: 560 }, permissions: ["clipboard-read", "clipboard-write"] });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

/**
 * A stand-in game bundle that speaks only the host protocol. The speedrun is
 * the host's harness, so these specs never depend on any real game's wording
 * (each game has its own spec). It shows which level it got and its saved
 * moves, and finishes on demand.
 */
const STUB_GAME = `<!doctype html><meta charset="utf-8"><title>Stub game</title>
<main>
  <p id="level"></p>
  <p id="moves"></p>
  <button id="move">Stub move</button>
  <button id="win">Stub win</button>
  <button id="lose">Stub lose</button>
</main>
<script>
  var send = function (message) { parent.postMessage({ protocol: ${JSON.stringify(PROTOCOL)}, version: ${PROTOCOL_VERSION}, message: message }, "*"); };
  var state = { moves: 0 };
  var max = 1;
  var show = function () { document.getElementById("moves").textContent = "Moves: " + state.moves; };
  addEventListener("message", function (e) {
    var m = e.source === parent && e.data && e.data.message;
    if (!m || m.type !== "init") return;
    max = m.maxTries;
    if (m.savedState && typeof m.savedState.moves === "number") state = m.savedState;
    document.getElementById("level").textContent = "Level #" + m.puzzleNumber;
    show();
  });
  document.getElementById("move").onclick = function () { state = { moves: state.moves + 1 }; show(); send({ type: "state", state: state }); };
  document.getElementById("win").onclick = function () {
    send({ type: "complete", outcome: "won", tries: 1, shareBody: "x", scoreLabel: "Stub won in 1", score: 100, perfect: true });
  };
  document.getElementById("lose").onclick = function () {
    send({ type: "complete", outcome: "lost", tries: max, shareBody: "x", scoreLabel: "Stub lost", score: 0 });
  };
  send({ type: "ready" });
</script>`;

/** Run the speedrun over the first `count` games of the real playtest catalog that have 2+ levels. */
async function serveRun(page: Page, count: number, { stub = true } = {}): Promise<PlaytestGame[]> {
  const real = (await (await page.request.get(`/cdn/${playtestCatalogPath()}`)).json()) as PlaytestCatalog;
  const games = real.games.filter((g) => g.levels.length >= 2).slice(0, count);
  expect(games).toHaveLength(count);
  await page.route(`**/cdn/${playtestCatalogPath()}`, (route) => route.fulfill({ json: { ...real, games } }));
  if (stub) await page.route("**/cdn/games/*/*/index.html", (route) => route.fulfill({ contentType: "text/html", body: STUB_GAME }));
  return games;
}

const game = (page: Page) => page.frameLocator('iframe[title="Daily puzzle"]');

test("speedrun plays two games back to back with Keep by default, a level switch, feedback and a report", async ({ page }) => {
  const [first, second] = await serveRun(page, 2);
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

  // Game 1 gets its first level, by its synthetic puzzle number, and saves its board per level.
  const main = page.locator("main");
  await expect(page.getByLabel("Game 1 of 2")).toHaveText("1 / 2");
  await expect(main).toHaveAttribute("data-speedrun-game", first!.game.id);
  await expect(game(page).locator("#level")).toHaveText(`Level #${first!.levels[0]!.puzzleNumber}`);
  await game(page).getByRole("button", { name: "Stub move" }).click();
  await expect(game(page).locator("#moves")).toHaveText("Moves: 1");

  // Another level is a fresh board; going back restores this one.
  const switcher = (n: number) => page.getByRole("button", { name: new RegExp(`^Level ${n} of ${first!.levels.length}\\. Switch level$`) });
  const levels = page.getByRole("dialog", { name: `${first!.title} levels` });
  await switcher(1).click();
  await levels.getByRole("button", { name: new RegExp(`^Level 2: `) }).click();
  await expect(main).toHaveAttribute("data-speedrun-level", first!.levels[1]!.id);
  await expect(game(page).locator("#level")).toHaveText(`Level #${first!.levels[1]!.puzzleNumber}`);
  await expect(game(page).locator("#moves")).toHaveText("Moves: 0");
  await switcher(2).click();
  await levels.getByRole("button", { name: new RegExp(`^Level 1: `) }).click();
  await expect(game(page).locator("#moves")).toHaveText("Moves: 1");
  await page.reload();
  await expect(game(page).locator("#moves")).toHaveText("Moves: 1");

  // Finishing opens the shared results sheet: tier, 0-100 score and the game's own line, with Keep as the one-tap action.
  await game(page).getByRole("button", { name: "Stub win" }).click();
  const sheet = page.getByRole("region", { name: "Results" });
  await expect(sheet.getByRole("button", { name: "Hide results: Purrfect 100 Stub won in 1" })).toHaveAttribute("aria-expanded", "true");
  await expect(sheet.getByRole("button", { name: "Something off" })).toHaveAttribute("aria-expanded", "false");
  await expect(sheet.getByRole("region", { name: "What's off" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Skip", exact: true })).toHaveCount(0);

  // The level switcher shows the finished level's score.
  await switcher(1).click();
  await expect(levels.getByRole("button", { name: /^Level 1: / })).toContainText("Purrfect 100 · Stub won in 1");
  await levels.getByLabel("Close").click();

  // One tap keeps it and moves on.
  await sheet.getByRole("button", { name: "Keep, next" }).click();
  await expect(page.getByLabel("Game 2 of 2")).toHaveText("2 / 2");
  await expect(main).toHaveAttribute("data-speedrun-game", second!.game.id);
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0]).toMatchObject({ kind: "response", gameId: first!.game.id });
  expect(posts[0]!.run.entries[first!.game.id]!.feedback!.verdict).toBe("keep");

  // Game 2 is lost, then flagged.
  await expect(game(page).locator("#level")).toHaveText(`Level #${second!.levels[0]!.puzzleNumber}`);
  await game(page).getByRole("button", { name: "Stub lose" }).click();
  await expect(sheet.getByRole("button", { name: "Hide results: Knocked off 0 Stub lost" })).toBeVisible();
  await sheet.getByRole("button", { name: "Something off" }).click();
  const form = sheet.getByRole("region", { name: "What's off" });
  for (const chip of ["Not fun", "Confusing rules", "Too easy", "Too hard", "Bugs or controls", "Feels like a clone", "Too long"]) {
    await expect(form.getByRole("checkbox", { name: chip })).toBeVisible();
  }
  await form.getByRole("checkbox", { name: "Too hard" }).check();
  await form.getByRole("radio", { name: "Cut the game" }).check();
  await form.getByRole("textbox", { name: "Note (optional)" }).fill("Lost before I got it.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await sheet.getByRole("button", { name: "Save, finish" }).click();

  // The end screen and the report.
  await expect(page.getByRole("heading", { name: "Speedrun done" })).toBeVisible();
  await expect(page.getByTestId("speedrun-tally")).toHaveText("1 keep · 0 fix · 1 cut · 0 skipped · 0 to go");
  const row = page.locator(`.speedrun-row[data-game="${second!.game.id}"]`);
  await expect(row).toContainText("Cut: Too hard");
  await expect(row).toContainText("Lost before I got it.");
  await expect.poll(() => posts.map((p) => `${p.kind}:${p.gameId ?? ""}`)).toEqual([
    `response:${first!.game.id}`,
    `response:${second!.game.id}`,
    "report:",
  ]);
  await expect(page.getByText("Report saved to /repo/.speedrun/feedback.md")).toBeVisible();

  await page.getByRole("button", { name: "Copy report" }).click();
  await expect(page.getByRole("button", { name: "Copied!" })).toBeVisible();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  const cell = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  expect(report).toContain("2 games: 1 keep, 0 fix, 1 cut · 2 played, 0 skipped, 0 not reached");
  expect(report).toContain(`### ${second!.title} (${second!.game.id} ${second!.game.version}): Cut`);
  expect(report).toContain("- Problems: Too hard\n- Note: Lost before I got it.");
  expect(report).toMatch(new RegExp(`\\| 1 \\| ${cell(first!.title)} \\| ${cell(first!.levels[0]!.name)} \\(fresh\\) \\| Purrfect 100 · Stub won in 1 \\| Keep \\|`));
  expect(report).toMatch(new RegExp(`\\| 2 \\| ${cell(second!.title)} \\| .+ \\| Knocked off 0 · Stub lost \\| Cut: Too hard \\|`));
  expect(await page.locator("main").innerText()).not.toMatch(EMOJI);

  // The player's real history is untouched.
  const keys = await page.evaluate(() => Object.keys(localStorage));
  // (The units choice is seeded by playwright.config.ts, not written by the run.)
  expect(keys.filter((k) => k.startsWith("dg:") && k !== "dg:v2:units")).toEqual([]);
  expect(keys).toContain("purrhaps:speedrun:v1:run");
});

test("real game bundles connect; without the speedrun server the run stays on the device, skips are recorded and Reset starts over", async ({ page }) => {
  const [first] = await serveRun(page, 2, { stub: false });
  await page.goto("/speedrun/");
  await expect(page.getByText(/No speedrun server here/)).toBeVisible();
  await page.getByRole("button", { name: "Start speedrun" }).click();

  // The real bundle loads in the sandbox and answers the host: the loader leaves once it connects.
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  await expect(page.locator(".game-loading")).toHaveCount(0, { timeout: 10_000 });

  await page.getByRole("button", { name: "Skip", exact: true }).click();
  const sheet = page.getByRole("region", { name: "Skip feedback" });
  await expect(sheet).toContainText(`Skipping ${first!.title}`);
  await sheet.getByRole("button", { name: "Back to game" }).click();
  await expect(sheet).toHaveCount(0);
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await sheet.getByRole("button", { name: "Skip, next" }).click();
  await expect(page.getByLabel("Game 2 of 2")).toBeVisible();
  await expect(page.locator(".game-loading")).toHaveCount(0, { timeout: 10_000 });

  // A reload resumes the run where it was.
  await page.reload();
  await expect(page.getByLabel("Game 2 of 2")).toBeVisible();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await sheet.getByRole("button", { name: "Skip, finish" }).click();
  await expect(page.getByTestId("speedrun-tally")).toHaveText("0 keep · 0 fix · 0 cut · 2 skipped · 0 to go");
  await expect(page.getByText("Saved on this device: copy the report to share it.")).toBeVisible();

  await page.getByRole("button", { name: "Reset run" }).click();
  await page.getByRole("button", { name: "Tap again to reset" }).click();
  await expect(page.getByRole("button", { name: "Start speedrun" })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("purrhaps:speedrun:")))).toEqual([]);
});
