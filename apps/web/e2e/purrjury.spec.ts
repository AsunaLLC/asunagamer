import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { accuse, answerOf, pawsFor, type Puzzle, resultOf, sniff, type State } from "../../../games/purrjury/src/logic";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

const STATE = "dg:v3:state:purrjury";
const MAX = 6;

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "purrjury");
  await page.goto("/play/?p=1");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  return { game, puzzle: manifest.puzzle as Puzzle };
}

const lives = (game: FrameLocator) => game.locator(".kit-lives");
const livesLeft = (n: number) => `${n} ${n === 1 ? "life" : "lives"} left`;
const accuseButton = (game: FrameLocator) => game.getByRole("button", { name: /^Accuse/ });

async function start(game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Purrjury" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-dare")).toContainText("Mewtex");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
}

async function mark(game: FrameLocator, p: Puzzle, culprit: number, liars: number) {
  for (const [i, name] of p.cats.entries()) {
    await game.getByRole("button", { name: `${name} is ${(liars >> i) & 1 ? "lying" : "truthful"}` }).tap();
  }
  await game.getByRole("button", { name: `${p.cats[culprit]} did it` }).tap();
}

test("Purrjury: sniff a clue, mark every cat, resume, accuse twice to close the case", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { game, puzzle } = await open(page, request);
  const right = answerOf(puzzle);
  const paws = pawsFor(puzzle, MAX);
  await start(game);
  await expect(game.getByText(puzzle.scene)).toBeVisible();

  await game.getByRole("button", { name: `Sniff for ${puzzle.clues[0]!.text}, costs 1 life` }).tap();
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(paws - 1));
  await expect(game.locator(".clue").first()).toContainText(puzzle.clues[0]!.there ? "There!" : "Not there");

  await expect(accuseButton(game)).toBeDisabled();
  await mark(game, puzzle, right.culprit, right.liars);
  await expect(accuseButton(game)).toBeEnabled();

  // Marks are saved: a reload keeps them, with no intro.
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STATE)).toContain(`"culprit":${right.culprit}`);
  await page.reload();
  await expect(lives(game)).toHaveAttribute("aria-label", livesLeft(paws - 1), { timeout: 10_000 });
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.getByRole("button", { name: `${puzzle.cats[right.culprit]} did it` })).toHaveAttribute("aria-pressed", "true");
  expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // One verdict: the first tap arms, the second accuses.
  await accuseButton(game).tap();
  await expect(game.locator(".kit-message")).toContainText("Tap Accuse again");
  await accuseButton(game).tap();

  const expected = resultOf(accuse(sniff({ sniffs: [], accusation: null }, puzzle, MAX, 0), puzzle, right), puzzle, MAX)!;
  expect(expected.outcome).toBe("won");
  const sheet = results(page);
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  await expect(game.locator(".verdict.ok")).toHaveCount(puzzle.cats.length);
  await expect(accuseButton(game)).toBeHidden();

  await page.reload();
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(errors).toEqual([]);
});

test("Purrjury is lost on a wrong verdict", async ({ page, request }) => {
  const { game, puzzle } = await open(page, request);
  const right = answerOf(puzzle);
  await start(game);
  // The wrong culprit (the right one with one cat misjudged would clear it).
  const wrong = { culprit: (right.culprit + 1) % puzzle.cats.length, liars: right.liars };
  await mark(game, puzzle, wrong.culprit, wrong.liars);
  await accuseButton(game).tap();
  await accuseButton(game).tap();
  const state: State = accuse({ sniffs: [], accusation: null }, puzzle, wrong);
  const expected = resultOf(state, puzzle, MAX)!;
  expect(expected.outcome).toBe("lost");
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText(expected.scoreLabel!);
  expect(await sharedBody(page)).toBe(expected.shareBody);
  await collapseResults(page);
  // The cat accused and the real culprit are both marked wrong.
  await expect(game.locator(".verdict.wrong")).toHaveCount(2);
});
