import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import type { Puzzle } from "../../../games/purrtent-pending/src/logic";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { sharedBody } from "./share";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

const TITLE = "Purrtent Pending";

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "purrtent-pending");
  await page.goto("/");
  await page.getByRole("region", { name: TITLE }).getByRole("link", { name: "Play" }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  return { frame: page.frameLocator("iframe"), puzzle: manifest.puzzle as Puzzle, maxTries: manifest.maxTries };
}

async function file(frame: FrameLocator, claim: string) {
  await frame.getByRole("button", { name: claim, exact: true }).tap();
  await expect(frame.getByRole("button", { name: claim, exact: true })).toHaveAttribute("aria-pressed", "true");
  await frame.getByRole("button", { name: "File claim", exact: true }).tap();
}

test("Purrtent Pending: inspect evidence, resume selections and explanations, win and review", async ({ page, request }) => {
  const { frame, puzzle } = await open(page, request);
  await expect(frame.getByRole("dialog", { name: `How to play ${TITLE}` })).toBeVisible({ timeout: 10_000 });
  await expect(frame.getByRole("figure", { name: "Demo" })).toBeVisible();
  await frame.getByRole("button", { name: "Start" }).tap();

  await expect(frame.locator(".case-title")).toHaveText(`Case 1/5 · ${puzzle.drawings[0]!.answer}`);
  await expect(frame.getByRole("region", { name: "Patent evidence" })).toBeVisible();
  await expect(frame.getByRole("button", { name: "File claim" })).toBeDisabled();
  // Recognition alone is not a move: names are already printed, and there is no label tray.
  await expect(frame.locator(".deck, .strip")).toHaveCount(0);
  await frame.getByRole("button", { name: `Zoom in on ${puzzle.drawings[0]!.answer}`, exact: true }).tap();
  await expect(frame.getByRole("dialog", { name: puzzle.drawings[0]!.answer })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(frame.getByRole("dialog")).toHaveCount(0);

  const first = puzzle.drawings[0]!;
  const wrong = first.claims.find((_, i) => i !== first.correct)!;
  await file(frame, wrong);
  await expect(frame.locator(".claim").filter({ hasText: wrong })).toBeDisabled();
  await expect(frame.locator(".kit-paw.spent")).toHaveCount(1);
  await frame.getByRole("button", { name: first.claims[first.correct]!, exact: true }).tap();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v3:state:purrtent-pending"))).toContain(`"selected":${first.correct}`);
  await page.reload();
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(frame.getByRole("button", { name: first.claims[first.correct]!, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(frame.locator(".claim:disabled")).toHaveCount(1);
  await frame.getByRole("button", { name: "File claim", exact: true }).tap();
  await expect(frame.locator(".explanation")).toHaveText(first.note);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v3:state:purrtent-pending"))).toContain(`"picks":[${first.claims.indexOf(wrong)},${first.correct}]`);
  await page.reload();
  await expect(frame.locator(".explanation")).toHaveText(first.note);
  await frame.getByRole("button", { name: "Next case" }).tap();

  for (const [i, d] of puzzle.drawings.entries()) {
    if (i === 0) continue;
    await file(frame, d.claims[d.correct]!);
    if (i < puzzle.drawings.length - 1) await frame.getByRole("button", { name: "Next case" }).tap();
  }
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("5/5 cases · 6 filings");
  await expect(dialog).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await sharedBody(page)).toBe("⬛🟪\n🟪\n🟪\n🟪\n🟪\n😾");
  await page.reload();
  await expect(dialog).toContainText("5/5 cases · 6 filings");
  await expect(dialog.getByTestId("stat-played")).toHaveText("1");
  await dialog.getByLabel("Close").tap();
  const review = frame.getByRole("region", { name: "Results review" });
  await expect(review).toContainText("US 2,612,994 · 1952");
  await expect(review).toContainText("Classifying apparatus and method");
  await expect(review).toContainText(wrong);
  for (const d of puzzle.drawings) await expect(review).toContainText(d.note);
  await expect(frame.getByRole("button", { name: "File claim" })).toHaveCount(0);
});

test("Purrtent Pending: eight filings lose, with unvisited cases explained on reopen", async ({ page, request }) => {
  const { frame, puzzle, maxTries } = await open(page, request);
  await frame.getByRole("button", { name: "Start" }).tap({ timeout: 10_000 });
  let used = 0;
  for (const d of puzzle.drawings) {
    for (const claim of d.claims.filter((_, i) => i !== d.correct)) {
      if (used === maxTries) break;
      await file(frame, claim);
      used++;
      await expect(frame.locator(".kit-paw.spent")).toHaveCount(used);
    }
    if (used === maxTries) break;
    await file(frame, d.claims[d.correct]!);
    used++;
    await frame.getByRole("button", { name: "Next case" }).tap();
  }
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Knocked off");
  await expect(dialog).toContainText("1/5 cases · 8 filings");
  expect(await sharedBody(page)).toBe("⬛⬛⬛⬛🟪\n⬛⬛⬛\n😼");
  await page.reload();
  await expect(dialog).toContainText("1/5 cases · 8 filings");
  await dialog.getByLabel("Close").tap();
  const review = frame.getByRole("region", { name: "Results review" });
  for (const d of puzzle.drawings) await expect(review).toContainText(d.claims[d.correct]!);
  await expect(review.getByText("You did not reach this case.", { exact: true })).toHaveCount(3);
});

test("Purrtent Pending: demo claims stay inside the player on the smallest screen", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 560 });
  const { frame } = await open(page, request);
  const screen = frame.locator(".kit-player-screen");
  await expect(screen).toBeVisible();
  const fits = () => screen.evaluate((node) => {
    const bounds = node.getBoundingClientRect();
    return [...node.querySelectorAll(".demo p")].every((p) => {
      const rect = p.getBoundingClientRect();
      return rect.top >= bounds.top && rect.bottom <= bounds.bottom;
    });
  });
  await expect.poll(fits).toBe(true);
  await expect(screen.locator(".approved")).toBeVisible({ timeout: 10_000 });
  await expect.poll(fits).toBe(true);
});
