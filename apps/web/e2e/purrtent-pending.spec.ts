import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import type { Puzzle } from "../../../games/purrtent-pending/src/logic";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

const TITLE = "Purrtent Pending";

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "purrtent-pending");
  await page.goto("/");
  await page.locator("section.today").getByRole("link", { name: "Play", exact: true }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  const puzzle = manifest.puzzle as Puzzle;
  const answers = puzzle.drawings.map((d) => d.answer);
  const cards = [...answers, ...puzzle.decoys].sort((a, b) => a.localeCompare(b, "en"));
  return { frame: page.frameLocator("iframe"), puzzle, answers, cards, maxTries: manifest.maxTries };
}

const cardButton = (frame: FrameLocator, label: string) => frame.locator(".card", { hasText: label });

/** The primary gesture: drag a card onto the big drawing on show, with a real finger or a mouse. */
async function dragOntoViewer(page: Page, frame: FrameLocator, label: string, input: "touch" | "mouse") {
  const from = (await cardButton(frame, label).boundingBox())!;
  const to = (await frame.locator(".viewer-sheet").boundingBox())!;
  const [x0, y0, x1, y1] = [from.x + from.width / 2, from.y + from.height / 2, to.x + to.width / 2, to.y + to.height / 2];
  if (input === "mouse") {
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    await page.mouse.move(x1, y1, { steps: 10 });
    await page.mouse.up();
    return;
  }
  // Playwright only taps, so drive a one-finger touchscreen through CDP (touch-action applies).
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number, y?: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y: y! }] });
  await touch("touchStart", x0, y0);
  for (let i = 1; i <= 10; i++) await touch("touchMove", x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10);
  await touch("touchEnd");
  await cdp.detach();
}

/** The fallback: tap the card to pick it up, then tap the drawing's tab. */
async function tapMatch(frame: FrameLocator, drawing: number, label: string) {
  const card = cardButton(frame, label);
  if ((await card.locator(".card-badge").innerText()) === "ABCDE"[drawing]) return;
  await card.tap();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await frame.locator(".thumb").nth(drawing).tap();
  await expect(card.locator(".card-badge")).toHaveText("ABCDE"[drawing]!);
}

const spentPaws = (frame: FrameLocator) => frame.locator(".kit-paw.spent");

test("Purrtent Pending: drag to match, resume, count feedback, then win and review", async ({ page, request }) => {
  const { frame, answers, maxTries } = await open(page, request);
  await expect(frame.getByRole("dialog", { name: `How to play ${TITLE}` })).toBeVisible({ timeout: 10_000 });
  await expect(frame.getByRole("figure", { name: "Demo" })).toBeVisible();
  await frame.getByRole("button", { name: "Start" }).tap();

  const fileButton = frame.getByRole("button", { name: "File claim" });
  await expect(fileButton).toBeDisabled();

  // Swap the second and fourth drawings' answers: three of five right.
  const first = [...answers];
  [first[1], first[3]] = [first[3]!, first[1]!];
  for (const label of first.slice(0, 3)) await dragOntoViewer(page, frame, label, "touch");
  await expect(cardButton(frame, first[0]!).locator(".card-badge")).toHaveText("A");
  await expect(spentPaws(frame)).toHaveCount(0);

  // Mid-game reload resumes without the intro and keeps the picks.
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v3:state:purrtent-pending"))).toContain(first[2]!);
  await page.reload();
  await expect(frame.locator(".viewer-letter")).toHaveText("D");
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(cardButton(frame, first[2]!).locator(".card-badge")).toHaveText("C");

  for (const label of first.slice(3)) await dragOntoViewer(page, frame, label, "mouse");
  await fileButton.tap();
  await expect(frame.locator(".kit-message")).toContainText("3 of 5 right");
  await expect(spentPaws(frame)).toHaveCount(1);
  // Filing the same thing again would teach nothing, so it isn't allowed.
  await expect(fileButton).toBeDisabled();
  await expect(frame.locator(".notes-count")).toHaveText(["3/5"]);

  await tapMatch(frame, 1, answers[1]!);
  await tapMatch(frame, 3, answers[3]!);
  await fileButton.tap();

  const sheet = results(page);
  await expect(sheet).toContainText(`2/${maxTries} filings · Claim approved`);
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await sharedBody(page)).toBe("📜🟪🟪🟪⬛⬛\n📜🟪🟪🟪🟪🟪\n🐾🐾🐾");
  await page.reload();
  await expect(sheet).toContainText(`2/${maxTries} filings · Claim approved`);
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await collapseResults(page);

  const review = frame.getByRole("region", { name: "Results review" });
  await expect(review).toContainText("US 2,612,994 · 1952");
  await expect(review).toContainText("Classifying apparatus and method");
  await expect(review).toContainText("First right on filing 2");
  await expect(frame.getByRole("button", { name: "File claim" })).toBeHidden();
});

test("Purrtent Pending: five wrong filings are knocked off and the review shows the truth", async ({ page, request }) => {
  const { frame, answers, cards, maxTries, puzzle } = await open(page, request);
  await frame.getByRole("button", { name: "Start" }).tap({ timeout: 10_000 });

  // Each filing shifts every answer along the card list: nothing ever matches, and no two filings repeat.
  for (let k = 1; k <= maxTries; k++) {
    for (let i = 0; i < answers.length; i++) {
      await tapMatch(frame, i, cards[(cards.indexOf(answers[i]!) + k) % cards.length]!);
    }
    await frame.getByRole("button", { name: "File claim" }).tap();
    await expect(frame.locator(".kit-paw.spent")).toHaveCount(k);
  }

  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Claim rejected · best 0/5 matched");
  expect(await sharedBody(page)).toBe(`${"📜⬛⬛⬛⬛⬛\n".repeat(5)}😼`);
  await collapseResults(page);
  const review = frame.getByRole("region", { name: "Results review" });
  for (const d of puzzle.drawings) await expect(review).toContainText(d.answer);
  await expect(review).toContainText(`Decoys: ${[...puzzle.decoys].sort().join(", ")}`);
  await expect(frame.locator(".notes-cell.right")).toHaveCount(0);
});
