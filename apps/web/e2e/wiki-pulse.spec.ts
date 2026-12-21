import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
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

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A name button is labelled "Name, kind" (plus its state), as it reads on screen. */
const nameButton = (name: string) => new RegExp(`^${escapeRe(name)}, `);
const ruledOut = (name: string, g: string) => new RegExp(`^${escapeRe(name)}, .*: not graph ${g}$`);

/** Answer the graph on screen: pick a name, Submit. */
async function answer(game: FrameLocator, name: string) {
  await game.getByRole("button", { name: nameButton(name) }).tap();
  await expect(game.getByRole("button", { name: nameButton(name) })).toHaveAttribute("aria-pressed", "true");
  await game.getByRole("button", { name: `Submit: ${name}` }).tap();
}

async function reloadAfterSave(page: Page) {
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v3:state:wiki-pulse"))).not.toBeNull();
  await page.reload();
}

test("Wiki Pulse: five graphs in order, each with its own tries, a wrong answer that survives reload, and the review", async ({
  page,
  request,
}) => {
  const { game, answer: truth, decoy } = await open(page, request);

  // One graph at a time: no tabs to jump around, a 1 / 5 counter instead, and this graph's own tries.
  await expect(game.getByRole("tab")).toHaveCount(0);
  await expect(game.getByLabel("Graph 1 of 5")).toHaveText("1 / 5");
  await expect(game.getByText("3 tries left", { exact: true })).toBeVisible();

  // Reading a graph: tapping the chart places the cursor and reads out that week; arrows step it.
  const chart = game.getByRole("slider", { name: "Graph A timeline" });
  await chart.tap({ position: { x: 150, y: 50 } });
  await expect(chart).toHaveAttribute("aria-valuetext", /^Week of \d{1,2} \w{3} 20\d\d: /);
  await chart.press("End");
  await expect(chart).toHaveAttribute("aria-valuetext", /^Week of 22 Dec 2025: /);

  // Nothing is spent until Submit; a wrong answer uses one of graph A's tries and rules that name out for it.
  await expect(game.getByRole("button", { name: "Submit", exact: true })).toBeDisabled();
  await answer(game, decoy);
  await expect(game.getByText("2 tries left", { exact: true })).toBeVisible();
  await expect(game.getByRole("button", { name: ruledOut(decoy, "A") })).toBeDisabled();
  // Wrong is an obvious red X, not just a faded colour.
  await expect(game.getByRole("button", { name: ruledOut(decoy, "A") }).locator(".kit-mark.wrong svg")).toBeVisible();
  await expect(game.getByRole("button", { name: "Next graph" })).toBeHidden();

  await reloadAfterSave(page);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.getByText("2 tries left", { exact: true })).toBeVisible();
  await expect(game.getByRole("button", { name: ruledOut(decoy, "A") })).toBeDisabled();

  for (let g = 0; g < 5; g++) {
    const letter = LETTERS[g]!;
    await expect(game.getByLabel(`Graph ${g + 1} of 5`)).toHaveText(`${g + 1} / 5`);
    await expect(game.getByRole("heading", { name: `Graph ${letter}`, exact: true })).toBeVisible();
    // Every graph starts with its own three tries, whatever happened before.
    if (g > 0) await expect(game.getByText("3 tries left", { exact: true })).toBeVisible();
    await answer(game, truth(g));
    await expect(game.locator(".kit-message")).toHaveText(`Correct! Graph ${letter} is ${truth(g)}. +${g === 0 ? "2 points" : "3 points"}.`);
    // The answer and its story stay up until Next.
    await expect(game.locator(".reveal")).toContainText(truth(g));
    // Right is a purple paw, on the answer and on its step in the progress row.
    await expect(game.locator(".reveal .kit-mark.right")).toBeVisible();
    await expect(game.locator(".steps .step.done .kit-mark.right")).toHaveCount(g + 1);
    if (g < 4) await game.getByRole("button", { name: "Next graph" }).tap();
  }

  // The last story stays up until the player asks for the results.
  const sheet = results(page);
  await expect(sheet).toHaveCount(0);
  await game.getByRole("button", { name: "See results" }).tap();
  await expect(sheet).toContainText("14/15 points");
  expect(await sharedBody(page)).toContain("📈 A⬛🟪 B🟪 C🟪 D🟪 E🟪");
  await collapseResults(page);

  const review = game.getByRole("region", { name: "Results review" });
  const cards = review.locator(".review-card");
  await expect(cards).toHaveCount(6);
  await expect(cards.first()).toContainText(truth(0));
  await expect(cards.first()).toContainText("Right on try 2 · 2 points");
  await expect(cards.nth(4)).toContainText("Right first try · 3 points");
  await expect(cards.nth(4).locator(".verdict .kit-mark.right")).toBeVisible();
  await expect(cards.last()).toContainText(decoy);
  await expect(cards.last()).toContainText("You picked it for graph A.");
  await expect(review).toContainText("Wikimedia pageviews API");
  // The host's results sheet owns the score, tier and Mewtex's reaction; the game doesn't repeat them.
  await expect(game.getByText("14/15 points", { exact: true })).toHaveCount(0);
  await expect(game.getByText(/tries? left/)).toBeHidden();

  await page.reload();
  await expect(sheet).toContainText("14/15 points");
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await collapseResults(page);
  await expect(cards).toHaveCount(6);
});

test("Wiki Pulse: missing a graph shows its answer and moves on, so every graph is played; under 12 points is a loss", async ({
  page,
  request,
}) => {
  const { game, answer: truth, decoy } = await open(page, request);
  const next = game.getByRole("button", { name: "Next graph" });

  // Graph A: three wrong answers show the answer for no points, then Next moves on.
  await answer(game, decoy);
  await answer(game, truth(1));
  await answer(game, truth(2));
  await expect(game.locator(".kit-message")).toHaveText(`Not ${truth(2)}. Graph A was ${truth(0)}. No points.`);
  await expect(game.locator(".reveal")).toContainText(`The answer was${truth(0)}`);
  await expect(game.locator(".reveal .kit-mark.wrong")).toBeVisible();
  await expect(game.locator(".steps .step.shown .kit-mark.wrong")).toHaveCount(1);
  await expect(results(page)).toHaveCount(0);
  await next.tap();

  // Graph B: the same again.
  await expect(game.getByText("3 tries left", { exact: true })).toBeVisible();
  await answer(game, decoy);
  await answer(game, truth(2));
  await answer(game, truth(3));
  await next.tap();

  // C, D and E right first time: 0 + 0 + 3 + 3 + 3 = 9 of 15 points.
  for (let g = 2; g < 5; g++) {
    await answer(game, truth(g));
    if (g < 4) await next.tap();
  }
  await game.getByRole("button", { name: "See results" }).tap();

  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("9/15 points");
  expect(await sharedBody(page)).toContain("📈 A⬛⬛⬛ B⬛⬛⬛ C🟪 D🟪 E🟪");
  await collapseResults(page);

  const cards = game.getByRole("region", { name: "Results review" }).locator(".review-card");
  await expect(cards).toHaveCount(6);
  for (let g = 0; g < 5; g++) await expect(cards.nth(g)).toContainText(truth(g));
  await expect(cards.first()).toContainText("Answer shown · 0 points");
  await expect(cards.first().locator(".verdict .kit-mark.wrong")).toBeVisible();
  await expect(cards.nth(2)).toContainText("Right first try · 3 points");
  await expect(cards.last()).toContainText("You picked it for graphs A and B.");
  await expect(game.getByRole("button", { name: /^Submit/ })).toBeHidden();
});
