import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

interface WikiPulsePuzzle {
  subjects: { name: string }[];
  graphs: { subject: number }[];
}

const LETTERS = "ABCDE";

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "wiki-pulse");
  const puzzle = manifest.puzzle as WikiPulsePuzzle;
  await page.goto("/");
  await page.getByRole("region", { name: "Wiki Pulse" }).getByRole("link", { name: "Play" }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  const game = page.frameLocator("iframe");
  const intro = game.getByRole("dialog", { name: "How to play Wiki Pulse" });
  await expect(intro).toBeVisible({ timeout: 10_000 });
  await expect(intro.getByRole("figure", { name: "Demo" })).toBeVisible();
  await game.getByRole("button", { name: "Start" }).tap();
  const answer = (g: number) => puzzle.subjects[puzzle.graphs[g]!.subject]!.name;
  const used = new Set(puzzle.graphs.map((g) => g.subject));
  const decoy = puzzle.subjects.find((_, s) => !used.has(s))!.name;
  return { game, answer, decoy };
}

/** Answer the graph on screen: pick a name, Submit. */
async function answer(game: FrameLocator, name: string) {
  await game.getByRole("button", { name, exact: true }).tap();
  await expect(game.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
  await game.getByRole("button", { name: `Submit: ${name}` }).tap();
}

async function reloadAfterSave(page: Page) {
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v3:state:wiki-pulse"))).not.toBeNull();
  await page.reload();
}

test("Wiki Pulse: five graphs in order, a wrong answer that survives reload, Next after each match, and the review", async ({
  page,
  request,
}) => {
  const { game, answer: truth, decoy } = await open(page, request);

  // One graph at a time: no tabs to jump around, a 1 / 5 counter instead.
  await expect(game.getByRole("tab")).toHaveCount(0);
  await expect(game.getByLabel("Graph 1 of 5")).toHaveText("1 / 5");
  await expect(game.getByText("3 tries left", { exact: true })).toBeVisible();

  // Reading a graph: tapping the chart places the cursor and reads out that week; arrows step it.
  const chart = game.getByRole("slider", { name: "Graph A timeline" });
  await chart.tap({ position: { x: 150, y: 50 } });
  await expect(chart).toHaveAttribute("aria-valuetext", /^Week of \d{1,2} \w{3} 20\d\d: /);
  await chart.press("End");
  await expect(chart).toHaveAttribute("aria-valuetext", /^Week of 22 Dec 2025: /);

  // Nothing is spent until Submit; a wrong answer costs a try and rules that name out for graph A.
  await expect(game.getByRole("button", { name: "Submit", exact: true })).toBeDisabled();
  await answer(game, decoy);
  await expect(game.getByText("2 tries left", { exact: true })).toBeVisible();
  await expect(game.getByRole("button", { name: `${decoy}: not graph A` })).toBeDisabled();
  await expect(game.getByRole("button", { name: "Next graph" })).toBeHidden();

  await reloadAfterSave(page);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.getByText("2 tries left", { exact: true })).toBeVisible();
  await expect(game.getByRole("button", { name: `${decoy}: not graph A` })).toBeDisabled();

  for (let g = 0; g < 5; g++) {
    const letter = LETTERS[g]!;
    await expect(game.getByLabel(`Graph ${g + 1} of 5`)).toHaveText(`${g + 1} / 5`);
    await expect(game.getByRole("heading", { name: `Graph ${letter}`, exact: true })).toBeVisible();
    await answer(game, truth(g));
    await expect(game.locator(".kit-message")).toHaveText(`Correct! Graph ${letter} is ${truth(g)}.`);
    // The answer and its story stay up until Next.
    await expect(game.locator(".reveal")).toContainText(truth(g));
    if (g < 4) await game.getByRole("button", { name: "Next graph" }).tap();
  }

  // The last story stays up until the player asks for the results.
  const sheet = results(page);
  await expect(sheet).toHaveCount(0);
  await game.getByRole("button", { name: "See results" }).tap();
  await expect(sheet).toContainText("Solved in 2/3");
  expect(await sharedBody(page)).toContain("📈 A⬛🟪 B🟪 C🟪 D🟪 E🟪");
  await collapseResults(page);

  const review = game.getByRole("region", { name: "Results review" });
  const cards = review.locator(".review-card");
  await expect(cards).toHaveCount(6);
  await expect(cards.first()).toContainText(truth(0));
  await expect(cards.first()).toContainText("Right on try 2");
  await expect(cards.nth(4)).toContainText("Right first try");
  await expect(cards.last()).toContainText(decoy);
  await expect(cards.last()).toContainText("You picked it for graph A.");
  await expect(review).toContainText("Wikimedia pageviews API");
  // The host's results sheet owns the score, tier and Mewtex's reaction; the game doesn't repeat them.
  await expect(game.getByText("Solved in 2/3", { exact: true })).toHaveCount(0);
  await expect(game.getByText(/tries? left/)).toBeHidden();

  await page.reload();
  await expect(sheet).toContainText("Solved in 2/3");
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await collapseResults(page);
  await expect(cards).toHaveCount(6);
});

test("Wiki Pulse: three wrong answers end the game and the review shows the truth", async ({ page, request }) => {
  const { game, answer: truth, decoy } = await open(page, request);
  await answer(game, decoy);
  await answer(game, truth(1));
  await expect(game.getByText("1 try left", { exact: true })).toBeVisible();
  await answer(game, truth(2));

  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Out of tries");
  expect(await sharedBody(page)).toContain("📈 A⬛⬛⬛ B⬜ C⬜ D⬜ E⬜");
  await collapseResults(page);

  const cards = game.getByRole("region", { name: "Results review" }).locator(".review-card");
  await expect(cards).toHaveCount(6);
  for (let g = 0; g < 5; g++) await expect(cards.nth(g)).toContainText(truth(g));
  await expect(cards.first()).toContainText("Missed");
  await expect(cards.nth(1)).toContainText("Not reached");
  await expect(cards.last()).toContainText("You picked it for graph A.");
  await expect(game.getByRole("button", { name: /^Submit/ })).toBeHidden();
  await expect(game.getByText("Out of tries", { exact: true })).toHaveCount(0);
});
