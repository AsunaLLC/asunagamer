import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { pointsFor, TIGHT_POINTS } from "../../../games/fat-cat/src/logic";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

interface FatCatPuzzle {
  questions: { question: string; answer: number; unit: string }[];
}

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  // The spec types the payload's metric answers and reads its question text, so pin metric units
  // whatever the browser's region (only the host page has storage; the game frame is sandboxed).
  await page.addInitScript(() => {
    if (window === window.top) localStorage.setItem("dg:v2:units", "metric");
  });
  const manifest = await serveAsToday(page, request, "fat-cat");
  const { questions } = manifest.puzzle as FatCatPuzzle;
  await page.goto("/");
  await page.getByRole("region", { name: "Fat Cat" }).getByRole("link", { name: "Play" }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  const game = page.frameLocator("iframe");
  const intro = game.getByRole("dialog", { name: "How to play Fat Cat" });
  await expect(intro).toBeVisible({ timeout: 10_000 });
  await expect(intro.getByRole("figure", { name: "Demo" })).toBeVisible();
  await game.getByRole("button", { name: "Start" }).tap();
  return { game, questions, maxTries: manifest.maxTries };
}

async function range(game: FrameLocator, low: number, high: number, button = "Check range") {
  await game.getByRole("textbox", { name: /^From/ }).fill(String(low));
  await game.getByRole("textbox", { name: /^To/ }).fill(String(high));
  await game.getByRole("button", { name: button, exact: true }).tap();
}

test("Fat Cat: a crossed-out range, exact catches, a resume between questions and the review", async ({ page, request }) => {
  const { game, questions, maxTries } = await open(page, request);
  const [q1, q2, q3] = questions;
  const perQuestion = Math.floor(maxTries / 3);

  // A range the wrong way round is refused for free.
  await range(game, 100, 50);
  await expect(game.getByText("From must be lower than To.")).toBeVisible();
  await expect(game.getByText(`${perQuestion} tries left on this question`)).toBeVisible();

  // A miss is crossed out and costs a try and 20 points; an exact range then catches the answer.
  await expect(game.getByRole("heading", { name: q1!.question })).toBeVisible();
  await range(game, q1!.answer * 3, q1!.answer * 6);
  await expect(game.getByText(`${perQuestion - 1} tries left on this question`)).toBeVisible();
  await expect(game.getByRole("listitem").filter({ hasText: "Not in here" })).toHaveCount(1);
  await range(game, q1!.answer, q1!.answer);
  await expect(game.getByRole("button", { name: "Next question" })).toBeVisible();
  await expect(game.getByRole("button", { name: "Check range", exact: true })).toBeHidden();

  // Reloading keeps the caught question waiting, with no intro.
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("dg:v3:state:fat-cat") ?? "null")?.guesses?.[0]?.length ?? 0);
  await expect.poll(saved).toBe(2);
  await page.reload();
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await game.getByRole("button", { name: "Next question" }).tap();
  await expect(game.getByRole("heading", { name: q2!.question })).toBeVisible();
  await expect(game.getByText(`${perQuestion} tries left on this question`)).toBeVisible();

  // A broad catch keeps the answer hidden: lock it in, or tighten inside it.
  const broad: [number, number] = [Math.round(q2!.answer / 2), q2!.answer * 2];
  await range(game, ...broad);
  await expect(game.getByText("Caught! The answer is somewhere in", { exact: false })).toBeVisible();
  await expect(game.getByRole("button", { name: /^Lock in \d+ points$/ })).toBeVisible();
  await expect(game.getByRole("button", { name: "Next question" })).toBeHidden();
  // An exact range is worth full points, so it ends the question by itself.
  await range(game, q2!.answer, q2!.answer, "Tighten");
  await game.getByRole("button", { name: "Next question" }).tap();
  await range(game, q3!.answer, q3!.answer);

  const sheet = results(page);
  await expect(sheet).toContainText("280/300 points");
  const broadMark = pointsFor(broad) >= TIGHT_POINTS ? "🟪" : "🟧";
  expect(await sharedBody(page)).toBe(`🐾⬛🟪🥛\n🐾${broadMark}🟪🥛\n🐾🟪🥛`);
  await collapseResults(page);

  const review = game.getByRole("region", { name: /^Question \d$/ });
  await expect(review).toHaveCount(3);
  await expect(review.first()).toContainText(q1!.question);
  // A miss first: the catch scores 100 less 20.
  await expect(review.first()).toContainText("Caught: 80 points");
  await expect(review.nth(2)).toContainText("Caught: 100 points");

  await page.reload();
  await expect(sheet).toContainText("280/300 points");
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await collapseResults(page);
  await expect(review).toHaveCount(3);
});

test("Fat Cat: running out of tries ends a question and moves on, and missing all three is Knocked off", async ({ page, request }) => {
  const { game, questions, maxTries } = await open(page, request);
  const perQuestion = Math.floor(maxTries / 3);
  for (const [i, { answer }] of questions.entries()) {
    for (let t = 0; t < perQuestion; t++) await range(game, answer * (20 + 20 * t), answer * (30 + 20 * t));
    if (i < questions.length - 1) {
      // Out of tries: the answer is shown and the next question is always reached.
      await expect(game.getByText("Out of tries on this one.", { exact: false })).toBeVisible();
      await game.getByRole("button", { name: "Next question" }).tap();
      await expect(game.getByRole("heading", { name: questions[i + 1]!.question })).toBeVisible();
    }
  }

  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("0/300 points");
  await collapseResults(page);

  const review = game.getByRole("region", { name: /^Question \d$/ });
  await expect(review).toHaveCount(3);
  for (let i = 0; i < 3; i++) await expect(review.nth(i)).toContainText(`Not caught in ${perQuestion} tries: 0 points`);
  await expect(game.getByRole("button", { name: "Check range", exact: true })).toBeHidden();
});
