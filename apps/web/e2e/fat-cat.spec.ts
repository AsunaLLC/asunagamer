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

async function guess(game: FrameLocator, n: number) {
  await game.getByRole("textbox", { name: /^Your guess/ }).fill(String(n));
  await game.getByRole("button", { name: "Guess", exact: true }).tap();
}

test("Fat Cat: three questions on one pool of tries, a resume between them, and the review", async ({ page, request }) => {
  const { game, questions, maxTries } = await open(page, request);
  const [q1, q2, q3] = questions;

  // A miss, then a hit: the question waits for Next with its answer on screen.
  await expect(game.getByRole("heading", { name: q1!.question })).toBeVisible();
  await guess(game, q1!.answer * 3);
  await expect(game.getByText(`${maxTries - 1} tries left`)).toBeVisible();
  await guess(game, q1!.answer);
  await expect(game.getByRole("button", { name: "Next question" })).toBeVisible();
  await expect(game.getByRole("button", { name: "Guess", exact: true })).toBeHidden();

  // Reloading keeps the solved question waiting, with no intro.
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v3:state:fat-cat"))).not.toBeNull();
  await page.reload();
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await game.getByRole("button", { name: "Next question" }).tap();
  await expect(game.getByRole("heading", { name: q2!.question })).toBeVisible();
  await expect(game.getByText(`${maxTries - 2} tries left`)).toBeVisible();

  await guess(game, q2!.answer);
  await game.getByRole("button", { name: "Next question" }).tap();
  await guess(game, q3!.answer);

  const sheet = results(page);
  await expect(sheet).toContainText(`Solved in 4/${maxTries}`);
  expect(await sharedBody(page)).toBe("🐾⬛⬇️🟪🥛\n🐾🟪🥛\n🐾🟪🥛");
  await collapseResults(page);

  const review = game.getByRole("region", { name: /^Question \d$/ });
  await expect(review).toHaveCount(3);
  await expect(review.first()).toContainText(q1!.question);
  await expect(review.first()).toContainText("Solved in 2 tries");
  await expect(review.nth(2)).toContainText("Solved in 1 try");

  await page.reload();
  await expect(sheet).toContainText(`Solved in 4/${maxTries}`);
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await collapseResults(page);
  await expect(review).toHaveCount(3);
});

test("Fat Cat: running out of tries on question one shows every answer", async ({ page, request }) => {
  const { game, questions, maxTries } = await open(page, request);
  for (let i = 0; i < maxTries; i++) await guess(game, questions[0]!.answer * 10);

  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Out of tries");
  await collapseResults(page);

  const review = game.getByRole("region", { name: /^Question \d$/ });
  await expect(review).toHaveCount(3);
  await expect(review.first()).toContainText("Not solved");
  await expect(review.nth(1)).toContainText("Not reached");
  await expect(review.nth(2)).toContainText(questions[2]!.question);
  await expect(game.getByRole("button", { name: "Guess", exact: true })).toBeHidden();
});
