import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { FROZEN_NOW, serveAsToday } from "./queue";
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

async function pounce(game: FrameLocator, g: number, name: string) {
  const letter = LETTERS[g]!;
  await game.getByRole("tab", { name: new RegExp(`^Graph ${letter},`) }).tap();
  await game.getByRole("button", { name, exact: true }).tap();
  await expect(game.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
  await game.getByRole("button", { name: `Pounce: ${letter} is ${name}` }).tap();
}

async function reloadAfterSave(page: Page) {
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v3:state:wiki-pulse"))).not.toBeNull();
  await page.reload();
}

test("Wiki Pulse: scrub, a missed pounce that survives reload, a win and the case-file review", async ({ page, request }) => {
  const { game, answer, decoy } = await open(page, request);

  // Reading a graph: tapping the chart places the cursor and reads out that week; arrows step it.
  const chart = game.getByRole("slider", { name: "Graph A timeline" });
  await chart.tap({ position: { x: 150, y: 50 } });
  await expect(chart).toHaveAttribute("aria-valuetext", /^Week of \d{1,2} \w{3} 20\d\d: /);
  await chart.press("End");
  await expect(chart).toHaveAttribute("aria-valuetext", /^Week of 22 Dec 2025: /);

  // Nothing is spent until Pounce; a wrong pounce costs a paw and rules that name out for graph A.
  await expect(game.getByRole("button", { name: "Pounce", exact: true })).toBeDisabled();
  await pounce(game, 0, decoy);
  await expect(game.getByRole("img", { name: "2 lives left" })).toBeVisible();
  await expect(game.getByRole("button", { name: `${decoy}: not graph A` })).toBeDisabled();

  await reloadAfterSave(page);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.getByRole("img", { name: "2 lives left" })).toBeVisible();
  await expect(game.getByRole("button", { name: `${decoy}: not graph A` })).toBeDisabled();

  for (let g = 0; g < 5; g++) await pounce(game, g, answer(g));

  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("5/5 matched · 1 missed pounce");
  expect(await sharedBody(page)).toContain("📈 A⬛🟪 B🟪 C🟪 D🟪 E🟪");
  await dialog.getByLabel("Close").tap();

  const review = game.getByRole("region", { name: "Results review" });
  const cards = review.locator(".review-card");
  await expect(cards).toHaveCount(6);
  await expect(cards.first()).toContainText(answer(0));
  await expect(cards.first()).toContainText("Caught on pounce 2");
  await expect(cards.nth(4)).toContainText("First pounce");
  await expect(cards.last()).toContainText(`${decoy}`);
  await expect(cards.last()).toContainText("You pounced on it for graph A.");
  await expect(review).toContainText("Wikimedia pageviews API");

  await page.reload();
  await expect(dialog).toContainText("5/5 matched · 1 missed pounce");
  await expect(dialog.getByTestId("stat-played")).toHaveText("1");
  await dialog.getByLabel("Close").tap();
  await expect(cards).toHaveCount(6);
});

test("Wiki Pulse: three missed pounces knock you off and the review shows the truth", async ({ page, request }) => {
  const { game, answer, decoy } = await open(page, request);
  for (let g = 0; g < 3; g++) await pounce(game, g, decoy);

  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Knocked off");
  await expect(dialog).toContainText("0/5 matched · out of paws");
  expect(await sharedBody(page)).toContain("📈 A⬛ B⬛ C⬛ D⬜ E⬜");
  await dialog.getByLabel("Close").tap();

  const cards = game.getByRole("region", { name: "Results review" }).locator(".review-card");
  await expect(cards).toHaveCount(6);
  for (let g = 0; g < 5; g++) await expect(cards.nth(g)).toContainText(answer(g));
  await expect(cards.first()).toContainText("Got away");
  await expect(cards.last()).toContainText("You pounced on it for graphs A, B and C.");
  await expect(game.getByRole("button", { name: /^Pounce/ })).toBeHidden();
});
