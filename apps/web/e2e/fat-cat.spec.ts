import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

interface FatCatPuzzle {
  questions: { question: string; answer: number; unit: string }[];
}

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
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

async function range(game: FrameLocator, low: number, high: number) {
  await game.getByRole("textbox", { name: /^From/ }).fill(String(low));
  await game.getByRole("textbox", { name: /^To/ }).fill(String(high));
  await game.getByRole("button", { name: "Check range", exact: true }).tap();
}

test("Fat Cat: a crossed-out range, exact catches, a resume between questions and the review", async ({ page, request }) => {
  const { game, questions, maxTries } = await open(page, request);
  const [q1, q2, q3] = questions;

  // A range the wrong way round is refused for free.
  await range(game, 100, 50);
  await expect(game.getByText("From must be lower than To.")).toBeVisible();
  await expect(game.getByText(`${maxTries} tries left`)).toBeVisible();

  // A miss is crossed out and costs a try; an exact range catches the answer for full points.
  await expect(game.getByRole("heading", { name: q1!.question })).toBeVisible();
  await range(game, q1!.answer * 3, q1!.answer * 6);
  await expect(game.getByText(`${maxTries - 1} tries left`)).toBeVisible();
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
  await expect(game.getByText(`${maxTries - 2} tries left`)).toBeVisible();

  await range(game, q2!.answer, q2!.answer);
  await game.getByRole("button", { name: "Next question" }).tap();
  await range(game, q3!.answer, q3!.answer);

  const sheet = results(page);
  await expect(sheet).toContainText("300/300 points");
  expect(await sharedBody(page)).toBe("🐾⬛🟪🥛\n🐾🟪🥛\n🐾🟪🥛");
  await collapseResults(page);

  const review = game.getByRole("region", { name: /^Question \d$/ });
  await expect(review).toHaveCount(3);
  await expect(review.first()).toContainText(q1!.question);
  await expect(review.first()).toContainText("on try 2: 100 points");
  await expect(review.nth(2)).toContainText("on try 1: 100 points");

  await page.reload();
  await expect(sheet).toContainText("300/300 points");
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await collapseResults(page);
  await expect(review).toHaveCount(3);
});

test("Fat Cat: running out of tries on question one shows every answer", async ({ page, request }) => {
  const { game, questions, maxTries } = await open(page, request);
  const { answer } = questions[0]!;
  for (let i = 0; i < maxTries; i++) await range(game, answer * (20 + 20 * i), answer * (30 + 20 * i));

  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Out of tries");
  await collapseResults(page);

  const review = game.getByRole("region", { name: /^Question \d$/ });
  await expect(review).toHaveCount(3);
  await expect(review.first()).toContainText(`Not caught in ${maxTries} tries`);
  await expect(review.nth(1)).toContainText("Not reached");
  await expect(review.nth(2)).toContainText(questions[2]!.question);
  await expect(game.getByRole("button", { name: "Check range", exact: true })).toBeHidden();
});
