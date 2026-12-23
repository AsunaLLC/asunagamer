import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { pounce, type Puzzle, resultOf, type State } from "../../../games/shedding-season/src/logic";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:shedding-season";
const MAX = 4;

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "shedding-season");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, puzzle: manifest.puzzle as Puzzle };
}

const input = (game: FrameLocator) => game.getByRole("textbox", { name: "Your word for the selected rung" });
const rung = (game: FrameLocator, i: number) => game.getByRole("button", { name: new RegExp(`^Rung ${i + 1},`) });
const lives = (game: FrameLocator) => game.locator(".kit-lives");
const livesLeft = (n: number) => `${n} ${n === 1 ? "life" : "lives"} left`;

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Shedding Season" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
}

async function type(game: FrameLocator, i: number, word: string) {
  await rung(game, i).tap();
  await input(game).fill(word);
  await input(game).press("Enter");
}

test("Shedding Season: tap the fur ball, type the rest, slip once, resume, and review the ladder", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle } = await open(page, request);
  const words = puzzle.rungs.map((r) => r.word);
  await start(game);

  // The top word from the fur ball's letters.
  await rung(game, 0).tap();
  for (const ch of words[0]!) await game.getByRole("button", { name: `Type ${ch}` }).first().tap();
  await expect(input(game)).toHaveValue(words[0]!);
  await game.getByRole("button", { name: "Submit" }).tap();
  await expect(rung(game, 0)).toHaveAccessibleName(/ Right\.$/);

  // A refusal is free: letters the top word doesn't have.
  const bottom = words.length - 1;
  await rung(game, bottom).tap();
  await input(game).fill("ZZZ");
  await input(game).press("Enter");
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX));

  // A slip costs a paw: a real word from the pool, but not the clue's.
  const slip = [...words[bottom]!].reverse().join("") === words[bottom] ? "XYZ" : [...words[bottom]!].reverse().join("");
  await type(game, bottom, slip);
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX - 1));

  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STATE)).toContain(slip);
  await page.reload();
  await expect(rung(game, 0)).toHaveAccessibleName(/ Right\.$/, { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(MAX - 1));
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  for (let i = 1; i < words.length; i++) await type(game, i, words[i]!);

  let state: State = { pounces: [] };
  state = pounce(state, puzzle, MAX, 0, words[0]!);
  state = pounce(state, puzzle, MAX, bottom, slip);
  for (let i = 1; i < words.length; i++) state = pounce(state, puzzle, MAX, i, words[i]!);
  const expected = resultOf(state, puzzle, MAX)!;
  expect(expected).toMatchObject({ outcome: "won", score: 85 });
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".entry")).toBeHidden();

  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel!);
  await collapseResults(page);
  await expect(game.locator(".rung.solved")).toHaveCount(words.length);
  expect(errors).toEqual([]);
});

test("Shedding Season is lost after four slips", async ({ page, request }) => {
  const { game, puzzle } = await open(page, request);
  await start(game);
  const bottom = puzzle.rungs.length - 1;
  const pool = [...new Set(puzzle.rungs[0]!.word)];
  const slips: string[] = [];
  for (let k = 0; slips.length < MAX; k++) {
    const w = [pool[k % pool.length], pool[(k + 1) % pool.length], pool[(k + 2) % pool.length]].join("");
    if (w !== puzzle.rungs[bottom]!.word && !slips.includes(w)) slips.push(w);
  }
  let state: State = { pounces: [] };
  for (const w of slips) {
    await type(game, bottom, w);
    state = pounce(state, puzzle, MAX, bottom, w);
  }
  const expected = resultOf(state, puzzle, MAX)!;
  expect(expected.outcome).toBe("lost");
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".rung.missed")).toHaveCount(puzzle.rungs.length);
});
