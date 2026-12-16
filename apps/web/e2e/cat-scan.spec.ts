import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { Board, type Puzzle } from "../../../games/cat-scan/src/logic";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

const TITLE = "Cat Scan";
const STATE_KEY = "dg:v3:state:cat-scan";

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "cat-scan");
  await page.goto("/");
  await page.locator("section.today").getByRole("link", { name: "Play", exact: true }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  const frame = page.frameLocator("iframe");
  await expect(frame.getByRole("dialog", { name: `How to play ${TITLE}` })).toBeVisible({ timeout: 10_000 });
  await expect(frame.getByRole("figure", { name: "Demo" })).toBeVisible();
  await frame.getByRole("button", { name: "Start" }).tap();
  const puzzle = manifest.puzzle as Puzzle;
  return { frame, puzzle, board: new Board(puzzle) };
}

async function scan(frame: FrameLocator, text: string) {
  const chip = frame.getByRole("button", { name: text });
  await chip.tap();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await frame.getByRole("button", { name: "Run scan" }).tap();
}

const out = (frame: FrameLocator) => frame.locator('.card[data-state="out"]');

test("Cat Scan: preview, resume mid-game, corner it at par, share and review", async ({ page, request }) => {
  const { frame, puzzle, board } = await open(page, request);
  const route = board.route().map((q) => puzzle.questions[q]!);
  const hidden = puzzle.cards[board.target]!.name;
  await expect(frame.getByRole("button", { name: "Run scan" })).toBeDisabled();

  // Previewing tags every card with its answer and costs nothing.
  const first = frame.getByRole("button", { name: route[0]!.text });
  await first.tap();
  await expect(frame.locator(".card[data-preview]:not([data-preview=''])")).toHaveCount(16);
  await expect(frame.locator(".readout")).toContainText("Yes 8, no 8");
  await first.tap();
  await expect(first).toHaveAttribute("aria-pressed", "false");
  await expect(frame.locator(".kit-paw.spent")).toHaveCount(0);

  await scan(frame, route[0]!.text);
  await expect(out(frame)).toHaveCount(8);
  await expect(frame.locator(".kit-paw.spent")).toHaveCount(1);
  // One scan per kind of fact: the rest of that group locks.
  const sibling = puzzle.questions.find((q) => q.group === route[0]!.group && q.id !== route[0]!.id)!;
  await expect(frame.getByRole("button", { name: sibling.text })).toBeDisabled();

  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STATE_KEY)).toContain(route[0]!.id);
  await page.reload();
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(out(frame)).toHaveCount(8);

  for (const q of route.slice(1)) await scan(frame, q.text);
  await expect(frame.locator('.card[data-state="found"]')).toHaveText(new RegExp(hidden));
  const sheet = results(page);
  await expect(sheet).toContainText("Cornered in 4 scans · Purrfect!");
  const card = await sharedBody(page);
  expect(card).toBe("🟪🟪🟪🟪\n🐾 16 → 8 → 4 → 2 → 1 🐭");
  expect(card).not.toContain(hidden);

  // Reopening the finished puzzle shows the review and re-reports the result.
  await page.reload();
  await expect(sheet).toContainText("Cornered in 4 scans · Purrfect!");
  await collapseResults(page);
  const review = frame.getByRole("region", { name: "Your result" });
  await expect(review.getByRole("list", { name: "Your scans" }).getByRole("listitem")).toHaveCount(4);
  await expect(review.getByRole("list", { name: "Mewtex's route" }).getByRole("listitem")).toHaveCount(4);
  await expect(review).toContainText(`The hidden film: ${hidden}`);
  await expect(review).toContainText("Wikidata");
  await expect(frame.locator(".scans")).toBeHidden();
});

test("Cat Scan: spending a kind of fact too early can strand you", async ({ page, request }) => {
  const { frame, puzzle, board } = await open(page, request);
  const hidden = puzzle.cards[board.target]!.name;
  // The most even opening split is a trap on this board.
  for (const text of ["Released before 1990?", "Won an Oscar?", "Animated?", "Longer than 2 hours?"]) await scan(frame, text);
  await expect(frame.locator(".readout")).toContainText("No scan left could split the last 2");
  await expect(frame.locator('.card[data-state="revealed"]')).toHaveText(new RegExp(hidden));
  const sheet = results(page);
  await expect(sheet).toContainText("It slipped away · par 4");
  const card = await sharedBody(page);
  expect(card).toBe("⬛⬛⬛⬛\n🐾 16 → 10 → 6 → 4 → 2 💨");
  for (const text of [hidden, ...puzzle.questions.map((q) => q.text)]) expect(card).not.toContain(text);
  await collapseResults(page);
  await expect(frame.getByRole("region", { name: "Your result" }).getByText("Costly").first()).toBeVisible();
});
