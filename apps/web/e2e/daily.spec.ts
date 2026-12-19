import { type FrameLocator } from "@playwright/test";
import { expect, test } from "./fixtures";
import { catalog, findGame, finished, FROZEN_NOW, queuedDayFiles, seedResults, serveAsToday, TODAY } from "./queue";
import { results } from "./results";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

async function guess(game: FrameLocator, word: string) {
  await game.getByRole("textbox", { name: "Your guess" }).fill(word);
  await game.getByRole("button", { name: "Guess", exact: true }).click();
}

/** Common Thread: find each of the day's hidden words, moving on with Next word in between. */
async function solveThreads(game: FrameLocator, answers: string[]) {
  for (const [i, answer] of answers.entries()) {
    await guess(game, answer.toLowerCase());
    if (i < answers.length - 1) await game.getByRole("button", { name: "Next word", exact: true }).click();
  }
}

test("landing shows today's three puzzles from the first day in the queue, in order", async ({ page, request }) => {
  const first = (await catalog(request)).days[0]!;
  expect(first.puzzleNumber).toBe(TODAY);
  const [one, two, three] = first.puzzles;
  await page.goto("/");
  const today = page.locator("section.today");
  await expect(page.getByText(`Today's 3 by Mewtex · #${TODAY}`)).toBeVisible();
  if (first.note) await expect(today.locator(".bubble")).toHaveText(first.note);
  await expect(today.getByRole("heading", { name: `Puzzle 1 of 3: ${one!.title}` })).toBeVisible();
  const rows = today.locator(".day-list li");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText(one!.title);
  // The next puzzle is the featured card, with its tagline and the Play button inside.
  await expect(rows.nth(0)).toHaveAttribute("data-featured", "");
  await expect(rows.nth(0).getByRole("link", { name: "Play", exact: true })).toBeVisible();
  await expect(rows.nth(1)).not.toHaveAttribute("data-featured");
  if (one!.tagline) await expect(rows.nth(0)).toContainText(one!.tagline);
  await expect(rows.nth(1)).toContainText(two!.title);
  await expect(rows.nth(1)).toContainText("Locked");
  await expect(rows.nth(2)).toContainText(three!.title);
  await expect(rows.nth(1).getByRole("link")).toHaveCount(0);

  await today.getByRole("link", { name: "Play", exact: true }).click();
  await expect(page).toHaveURL(/\/play\/\?p=1$/);
  await expect(page.locator(".puzzle-meta")).toContainText(`#${TODAY} · 1/3 · ${one!.title}`);
});

test("landing → play → solve → the next puzzle unlocks", async ({ page, request }) => {
  // Drive one known game through the daily flow, wherever the queue put it.
  const slot = await serveAsToday(page, request, "common-thread");
  const answers = (slot.puzzle as { rounds: { answer: string }[] }).rounds.map((r) => r.answer);

  await page.goto("/");
  const today = page.locator("section.today");
  await expect(today.getByRole("heading", { name: "Puzzle 1 of 3: Common Thread" })).toBeVisible();
  await today.getByRole("link", { name: "Play", exact: true }).click();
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
  await expect(today.locator(".day-list li").first().getByRole("link", { name: "Continue" })).toBeVisible();
  await today.getByRole("link", { name: "Continue" }).click();
  // Resuming skips the intro.
  const resumed = page.frameLocator('iframe[title="Daily puzzle"]');
  await expect(resumed.getByRole("list", { name: "Wrong guesses" })).toContainText("WHISKERS");
  await expect(resumed.getByRole("dialog")).toHaveCount(0);

  await solveThreads(resumed, answers);
  // Word 1 on its second try (80), words 2 and 3 on their first (100): an average of 93.
  // The bar is the result: tier and score once, with the next puzzle as the one action.
  const sheet = results(page);
  await expect(sheet.getByRole("button", { name: "Hide results: Great 280/300 points" })).toBeVisible();
  await expect(sheet.locator(".day-list")).toHaveCount(0);
  await expect(sheet.getByText("280/300 points")).toHaveCount(1);
  await expect(sheet.getByText(/next/i)).toHaveCount(1);
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await expect(sheet.getByTestId("tier-great")).toHaveClass(/\bcurrent\b/);
  // No share until all three are done: the next puzzle is offered instead.
  await expect(sheet.getByRole("button", { name: /Share/ })).toHaveCount(0);
  const next = sheet.getByRole("link", { name: /^Next: / });
  await expect(next).toBeVisible();

  await page.goto("/");
  // The pill names its tier: its colour always has its meaning beside it.
  await expect(today.locator(".day-list li").first()).toContainText("Great · 280/300 points");
  await expect(today.getByRole("heading", { name: /^Puzzle 2 of 3: / })).toBeVisible();
  await expect(today.getByRole("link", { name: "Play next" })).toBeVisible();

  // The result survives a reload, and the list reopens the finished board.
  await page.reload();
  await today.getByRole("link", { name: /^Puzzle 1: Common Thread/ }).click();
  await expect(results(page).filter({ hasText: "280/300 points" })).toBeVisible();
  const board = page.frameLocator('iframe[title="Daily puzzle"]').locator("body");
  await expect(board).toContainText("WHISKERS");
  for (const answer of answers) await expect(board).toContainText(answer.toUpperCase());

  // And Next opens puzzle 2.
  await results(page).getByRole("link", { name: /^Next: / }).click();
  await expect(page).toHaveURL(/\/play\/\?p=2$/);
  await expect(page.locator(".puzzle-meta")).toContainText(`#${TODAY} · 2/3`);
});

test("later puzzles stay locked until the earlier ones are finished", async ({ page, request }) => {
  const [one, two] = (await catalog(request)).days[0]!.puzzles;
  await page.goto("/play/?p=3");
  await expect(page.getByText("Finish puzzle 1 first: puzzle 3 unlocks after it.")).toBeVisible();
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveCount(0);

  await seedResults(page, [finished(TODAY, 1, one!.game.id)]);
  await expect(page.getByText("Finish puzzle 2 first: puzzle 3 unlocks after it.")).toBeVisible();

  await seedResults(page, [finished(TODAY, 1, one!.game.id), finished(TODAY, 2, two!.game.id, { outcome: "lost" })]);
  await expect(page.locator('iframe[title="Daily puzzle"]')).toBeVisible();
  await expect(page.locator(".puzzle-meta")).toContainText(`#${TODAY} · 3/3`);
  // Without ?p=, /play/ opens the next unfinished puzzle.
  await page.goto("/play/");
  await expect(page.locator("main[data-slot]")).toHaveAttribute("data-slot", "3");
});

test("finishing all three keeps the streak and shares one card for the day", async ({ page, context, request }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const days = (await catalog(request)).days;
  const [a, b, c] = days[0]!.puzzles;
  await page.goto("/");
  // Two of three yesterday-style results don't make a streak day; three do, won or lost.
  await seedResults(page, [
    finished(TODAY, 1, a!.game.id, { scoreLabel: "22/28 points", shareBody: "🟪🟧" }),
    finished(TODAY, 2, b!.game.id, { outcome: "lost", tries: 5, maxTries: 5, shareBody: "" }),
  ]);
  const today = page.locator("section.today");
  await expect(today).not.toContainText("streak");
  await expect(today.getByRole("button", { name: /Share/ })).toHaveCount(0);

  await seedResults(page, [
    finished(TODAY, 1, a!.game.id, { scoreLabel: "22/28 points", shareBody: "🟪🟧" }),
    finished(TODAY, 2, b!.game.id, { outcome: "lost", tries: 5, maxTries: 5, shareBody: "" }),
    finished(TODAY, 3, c!.game.id, { shareBody: "🐾🐾" }),
  ]);
  // A finished day says so, with the countdown: one lost puzzle never makes it read as unfinished.
  await expect(today.getByRole("heading", { name: "All done for today" })).toBeVisible();
  // The streak and the countdown, nothing else: no Mewtex streak beside them.
  await expect(today.locator(".today-done-meta")).toHaveText(/^\s*1-day streak · Next puzzles in /);
  await expect(today).not.toContainText(/beaten|2 of 3/);
  // The day's meter sits under the list: one fill in the day's tier colour, never a stripe a puzzle
  // that could read as the puzzles' own colours. Two 88s and a loss: 176/300, a Cleared day.
  await expect(today.getByTestId("purr-meter-total")).toContainText("176/300");
  const fill = today.getByTestId("purr-meter").locator(".purr-meter-bar");
  await expect(fill).toHaveCount(1);
  const tier = await fill.getAttribute("data-tier");
  expect(tier).toBe("cleared");
  await expect(fill).toHaveCSS("background-color", await today.evaluate((_, t) => {
    const probe = document.createElement("span");
    probe.className = "tier-pill";
    probe.dataset.tier = t!;
    document.body.append(probe);
    const bg = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return bg;
  }, tier));
  await today.getByRole("button", { name: "Share score" }).click();
  await expect(today.getByRole("button", { name: "Copied!" })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const lines = text.split("\n");
  // The Purr Meter line: the day's points out of 300 and how it went against Mewtex.
  expect(lines[1]).toMatch(/^Purr meter \d+\/300 · (you beat Mewtex|\d+ short of Mewtex|a Purrfect day)$/);
  expect([lines[0], ...lines.slice(2, -1)]).toEqual([
    `Purrhaps #${TODAY} · 2/3 beaten`,
    "",
    `1. ${a!.title} · 22/28 points`,
    "🟪🟧",
    "",
    `2. ${b!.title} · Out of tries`,
    "",
    `3. ${c!.title} · Solved in 2/6`,
    "🐾🐾",
    "",
  ]);
  // Today's card carries a challenge link with all three scores.
  expect(text.split("\n").at(-1)).toMatch(/^http:\/\/localhost:\d+\/#challenge=[A-Za-z0-9_-]+$/);

  // The results sheet of the last puzzle offers the same combined share, and the streak counts the day.
  // Its stats are this game's own: one played, and no day streak among them.
  await page.goto("/play/?p=3");
  const sheet = results(page);
  await expect(sheet.getByRole("button", { name: "Share score" })).toBeVisible();
  await expect(sheet.locator(".day-done-title")).toHaveText("All done for today");
  await expect(sheet).toContainText("Next puzzles in");
  await expect(sheet.getByTestId("day-streak")).toHaveText("1-day streak");
  // "You beat Mewtex" on the meter says it: no Mewtex streak chip repeating it below.
  await expect(sheet.getByTestId("mewtex-streak")).toHaveCount(0);
  await expect(sheet.getByRole("heading", { name: "This game" })).toBeVisible();
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await expect(sheet.getByTestId("stat-streak")).toHaveCount(0);

  // All days marks it finished too, whatever was won.
  await page.goto("/games/");
  const row = page.locator(`.game-row[data-puzzle-number="${TODAY}"]`);
  // Its pill is coloured by the day's tier, so it names it; the day number beside it stays neutral.
  await expect(row.locator(".status-pill")).toHaveText(/^All 3 done · (Purrfect|Great|Good|Cleared|Knocked off)$/);
  await expect(row.locator(".game-stamp")).not.toHaveCSS("background-color", "rgb(101, 68, 240)");
  await expect(row).not.toContainText("beaten");
});

test("Score tiers and custom scoreLabel render across the results sheet, landing, and browser on 320px mobile", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const days = (await catalog(request)).days;
  const otherN = days.find((d) => d.puzzleNumber !== TODAY)!.puzzleNumber;
  // Results must belong to the game the queue put in each slot, or the host drops them as stale.
  const gameAt = (n: number) => days.find((d) => d.puzzleNumber === n)!.puzzles[0]!.game.id;
  // The longest line a game can write: one count, with a long unit.
  const longLabel = "999/1000 paw prints left all over the keyboard while Mewtex was napping";
  await seedResults(page, [
    finished(TODAY, 1, gameAt(TODAY), { tries: 1, shareBody: "🐾 🟪🟪🟪🟪🟪", scoreLabel: longLabel, score: 100, perfect: true }),
    finished(otherN, 1, gameAt(otherN), {
      outcome: "lost",
      tries: 1,
      maxTries: 1,
      shareBody: "🐾 11/28 pairs",
      scoreLabel: "11/28 pairs",
      score: 39,
      perfect: false,
    }),
  ]);

  await expect(page.locator("section.today .day-list li").first()).toContainText(`Purrfect · ${longLabel}`);
  const purrfectBg = "rgb(101, 68, 240)";
  const missedBg = "rgb(207, 195, 221)";
  // Only the pill wears the tier colour; the puzzle number stays neutral, so a colour never reads as a slot.
  const row = page.locator('section.today .day-row[data-tier="purrfect"]').first();
  await expect(row.locator(".status-pill")).toHaveCSS("background-color", purrfectBg);
  await expect(row.locator(".day-slot")).toHaveCSS("background-color", "rgb(255, 250, 240)");
  // The sheet's tiles are the game's own: the other day's result counts there only if it was the same game.
  const sameGame = gameAt(TODAY) === gameAt(otherN);

  await page.goto(`/play/?n=${TODAY}&p=1`);
  const purrfect = results(page);
  await expect(purrfect.getByRole("button", { name: `Hide results: Purrfect ${longLabel}` })).toBeVisible();
  await expect(purrfect.getByTestId("stat-played")).toHaveText(sameGame ? "2" : "1");
  await expect(purrfect.getByTestId("stat-purrfects")).toHaveText("1");
  await expect(purrfect.getByTestId("tier-purrfect")).toHaveText("1");
  await expect(purrfect.getByTestId("tier-purrfect")).toHaveClass(/\bcurrent\b/);
  // Score tiers count every result, whatever the game: the other day's loss is here too.
  await expect(purrfect.getByTestId("tier-missed")).toHaveText("1");
  // This result's tier is marked once, by its bar's shadow: no second ring, no heavier label.
  const marked = purrfect.getByTestId("tier-purrfect");
  await expect(marked).toHaveCSS("outline-style", "none");
  expect(await marked.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none");
  const label = (tier: string) => purrfect.locator(`.distribution li[data-tier="${tier}"] .dist-label`);
  expect(await label("purrfect").evaluate((el) => getComputedStyle(el).fontWeight)).toBe(
    await label("great").evaluate((el) => getComputedStyle(el).fontWeight),
  );
  // Every surface renders Purrfect with the exact same --pp-tier-purrfect colour (#6544f0).
  await expect(purrfect.locator('.results-tier[data-tier="purrfect"]')).toHaveCSS("background-color", purrfectBg);
  await expect(purrfect.getByTestId("tier-purrfect")).toHaveCSS("background-color", purrfectBg);
  await expect(purrfect.getByTestId("tier-missed")).toHaveCSS("background-color", missedBg);
  const sheetOverflow = await purrfect.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(sheetOverflow).toBe(false);

  await page.goto(`/play/?n=${otherN}&p=1`);
  const missed = results(page);
  // "11/28 pairs" is an older game version's wording: the host shows its score in today's words.
  await expect(missed.getByRole("button", { name: "Hide results: Knocked off Score 39" })).toBeVisible();
  await expect(missed.getByTestId("tier-missed")).toHaveClass(/\bcurrent\b/);
  await expect(missed.locator('.results-tier[data-tier="missed"]')).toHaveCSS("background-color", missedBg);
  await expect(missed.getByTestId("tier-missed")).toHaveCSS("background-color", missedBg);
  const missedPill = await missed.locator(".results-tier").boundingBox();
  const chevron = await missed.locator(".results-chevron").boundingBox();
  expect(missedPill!.x + missedPill!.width).toBeLessThanOrEqual(chevron!.x);

  await page.goto("/");
  // Today's result is on today's card; Stats & history (always shown) lists only the rest.
  await expect(page.locator('section.today .status-pill[data-tier="purrfect"]').first()).toHaveCSS("background-color", purrfectBg);
  await expect(page.locator('.history .tier-pill[data-tier="missed"]').first()).toHaveCSS("background-color", missedBg);

  await page.goto("/games/");
  await expect(page.locator(`.game-row[data-puzzle-number="${TODAY}"]`)).toContainText("1/3 done");
  await expect(page.locator(`.game-row[data-puzzle-number="${TODAY}"] .day-tier-dot[data-tier="purrfect"]`)).toHaveCSS(
    "background-color",
    purrfectBg,
  );
  await expect(page.locator(`.game-row[data-puzzle-number="${otherN}"]`)).toContainText("1/3 done");
  await expect(page.locator(`.game-row[data-puzzle-number="${otherN}"] .day-tier-dot[data-tier="missed"]`)).toHaveCSS(
    "background-color",
    missedBg,
  );
  const browserOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(browserOverflow).toBe(false);
});

test("stale results from a game that used to sit in a slot are ignored", async ({ page }) => {
  // A different game finished today's first puzzle before the queue shifted.
  await page.addInitScript((n) => {
    if (localStorage.getItem("dg:v2:game:" + n)) return;
    const stale = { puzzleNumber: n, gameId: "retired-game", outcome: "won", tries: 2, maxTries: 6, shareBody: "", completedAt: "2026-12-16T10:00:00Z" };
    localStorage.setItem("dg:v2:results", JSON.stringify({ [n]: stale }));
    localStorage.setItem("dg:v2:state:" + n, JSON.stringify({ guesses: ["crane", "chalk"] }));
  }, TODAY);
  await page.goto("/");
  await expect(page.locator("section.today").getByRole("link", { name: "Play", exact: true })).toBeVisible();
  await expect(page.locator("section.today")).not.toContainText("Won ·");
  // The retired game's result stays in the player's history, but not on today's list or in the streak.
  await expect(page.locator(".history")).toContainText("Retired Game");
  await expect(page.locator("section.today")).not.toContainText("-day streak");
  await page.goto("/play/");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toBeVisible();
  await expect(results(page)).toHaveCount(0);
});

test("/play/?n= loads a published day and falls back to today for invalid params", async ({ page, request }) => {
  await page.goto("/");
  const today = await page.locator("[data-puzzle-number]").getAttribute("data-puzzle-number");
  const { day } = (await findGame(request, "fat-cat"))!;
  const n = day.puzzleNumber;

  await page.goto(`/play/?n=${n}`);
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", String(n));
  await expect(page.locator(".puzzle-meta")).toContainText(`#${n} · 1/3 · ${day.puzzles[0]!.title}`);
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");

  await page.goto(`/play/?n=${n}&p=2`);
  await expect(page.getByText("Finish puzzle 1 first")).toBeVisible();

  await page.goto("/play/?n=0");
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", today!);

  await page.goto("/play/?n=nope&p=9");
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", today!);
  await expect(page.locator("main[data-slot]")).toHaveAttribute("data-slot", "1");
});

test("every queued day is published on consecutive days, and later days show 'not ready'", async ({ page, request }) => {
  const files = queuedDayFiles();
  const { days } = await catalog(request);
  expect(days.map((d) => d.puzzleNumber)).toEqual(files.map((_, i) => i + 1));
  for (const day of days) expect(day.puzzles.map((p) => p.slot)).toEqual([1, 2, 3]);

  const next = files.length + 1;
  const futureRes = await request.get(`/cdn/daily/${next}/manifest.json`);
  expect(futureRes.status()).toBe(404);

  await page.goto(`/play/?n=${next}`);
  await expect(page.getByText(`Puzzle #${next} isn't ready yet.`)).toBeVisible();
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Browse all days" })).toBeVisible();
});

test("each game opens on its how-to-play intro", async ({ page, request }) => {
  const games: [string, string, string][] = [
    ["tip-the-scale", "Tip the Scale", "Weigh"],
    ["pecking-order", "Purrecedence", "Submit order"],
    ["fat-cat", "Fat Cat", "Check range"],
    ["rule-breaker", "Rule Breaker", "Test this tile"],
    ["common-thread", "Common Thread", "Guess"],
    ["catwalk", "Catwalk", "Submit walk"],
  ];
  for (const [id, title, action] of games) {
    await page.unrouteAll();
    await serveAsToday(page, request, id);
    await page.goto("/play/?p=1");
    await expect(page.locator(".puzzle-meta")).toContainText(`#${TODAY} · 1/3 · ${title}`);
    const game = page.frameLocator('iframe[title="Daily puzzle"]');
    await expect(game.getByRole("dialog", { name: `How to play ${title}` })).toBeVisible();
    await game.getByRole("button", { name: "Start" }).click();
    await expect(game.getByRole("button", { name: action, exact: true })).toBeVisible();
    await expect(game.getByRole("button", { name: "How to play", exact: true })).toBeVisible();
  }
});

test("a day without its own puzzles shows 'not ready'", async ({ page }) => {
  await page.route(`**/cdn/daily/${TODAY + 1}/manifest.json`, (route) => route.fulfill({ status: 404 }));
  await page.clock.setFixedTime(new Date(FROZEN_NOW.getTime() + 86_400_000));
  await page.goto("/");
  await expect(page.locator("main[data-puzzle-number]")).toHaveAttribute("data-puzzle-number", String(TODAY + 1));
  // An unpublished day must not repeat yesterday's puzzles.
  await expect(page.getByRole("heading", { name: "Not ready yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Play", exact: true })).toHaveCount(0);

  await page.goto("/play/");
  await expect(page.getByText("Today's puzzles aren't ready yet.")).toBeVisible();
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveCount(0);
});

test("Mewtex watcher uses neutral reactions (never lives-left lines) when a game declares lives: false", async ({ page, request }) => {
  const slot = await serveAsToday(page, request, "price-check");
  // Override today's manifest so slot 1 declares lives: false (5 items, every round played).
  const orig = await (await request.get(`/cdn/daily/${TODAY}/manifest.json`)).json();
  await page.route(`**/cdn/daily/${TODAY}/manifest.json`, (route) =>
    route.fulfill({
      json: {
        ...orig,
        puzzles: [{ ...slot, slot: 1, lives: false }, orig.puzzles[1], orig.puzzles[2]],
      },
    }),
  );

  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await game.getByRole("button", { name: "Start" }).click();

  const bubble = page.locator(".watcher-bubble");
  const cat = page.locator(".watcher .mascot");
  // Play 4 of 5 items: items 3 and 4 would normally trigger lowLives ("Two lives left") and lastLife ("One life left").
  for (const amount of ["1.00", "2.00", "3.00", "4.00"]) {
    await game.getByRole("textbox").fill(amount);
    await game.getByRole("button", { name: "Check price" }).click();
    await expect(bubble).toHaveClass(/\bvisible\b/);
    await expect(bubble).not.toContainText(/life|lives|running low/i);
    await expect(cat).toHaveAttribute("data-mood", "smug");
  }
});

test("game runs in an opaque-origin sandbox", async ({ page }) => {
  await page.goto("/play/");
  await expect(page.locator('iframe[title="Daily puzzle"]')).toHaveAttribute("sandbox", "allow-scripts");
});

test("the results sheet's Score tiers add up across the day's games, not just this one", async ({ page, request }) => {
  await page.goto("/");
  const today = (await catalog(request)).days.find((d) => d.puzzleNumber === TODAY)!;
  const [first, second] = today.puzzles as [(typeof today.puzzles)[number], (typeof today.puzzles)[number]];
  expect(first.game.id).not.toBe(second.game.id);
  await seedResults(page, [
    finished(TODAY, 1, first.game.id, { puzzleId: first.puzzleId, outcome: "lost", tries: 6, score: 0, perfect: false, scoreLabel: "Out of tries" }),
    finished(TODAY, 2, second.game.id, { puzzleId: second.puzzleId, score: 20, perfect: false, scoreLabel: "Solved in 6/6", completedAt: "2026-12-16T18:05:00Z" }),
  ]);

  await page.goto(`/play/?n=${TODAY}&p=2`);
  const sheet = results(page);
  await expect(sheet.getByTestId("tier-cleared")).toHaveText("1");
  await expect(sheet.getByTestId("tier-cleared")).toHaveClass(/\bcurrent\b/);
  // The first game's loss counts too: the tiers are every result, not this game's alone.
  await expect(sheet.getByTestId("tier-missed")).toHaveText("1");
  // The tiles above stay this game's own record.
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
});
