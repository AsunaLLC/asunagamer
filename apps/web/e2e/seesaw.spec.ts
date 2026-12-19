import { type FrameLocator, type Page } from "@playwright/test";
import { catalogPath, type DailyManifest, manifestPath, type SlotManifest } from "@purrhaps/core";
import { allSeatings, type Puzzle, solutions, tilt, toSeating } from "../../../games/seesaw/src/logic";
import { expect, test } from "./fixtures";
import { settled } from "./layout";
import { gameFrame, measureDocument, report } from "./mobile";
import { catalog, findGame, FROZEN_NOW, manifest, serveAsToday, TODAY } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

// The smallest supported phone, so overflow and touch-target problems show up here first.
test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

/**
 * Serve level l2 (a slot manifest in the level library) as today's puzzle 1, the way `serveAsToday`
 * serves a published day: for a game Mewtex hasn't scheduled yet.
 */
async function serveLevelAsToday(page: Page): Promise<SlotManifest> {
  const res = await page.request.get("/cdn/levels/seesaw/l2.json");
  const target = ((await res.json()) as { puzzle: SlotManifest }).puzzle;
  const today = await manifest(page.request, TODAY);
  const puzzles = [target, ...today.puzzles.filter((p) => p.game.id !== target.game.id)].slice(0, 3).map((p, i) => ({ ...p, slot: i + 1 }));
  const served: DailyManifest = { ...today, puzzles };
  const real = await catalog(page.request);
  const days = real.days.map((d) =>
    d.puzzleNumber === TODAY ? { ...d, puzzles: puzzles.map(({ rules: _r, puzzle: _p, ...summary }) => summary) } : d,
  );
  await page.addInitScript(() => {
    if (window !== window.top) return;
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("purrhaps:cdn:")) sessionStorage.removeItem(key);
  });
  await page.route(`**/cdn/${manifestPath(TODAY)}`, (route) => route.fulfill({ json: served }));
  await page.route(`**/cdn/${catalogPath()}`, (route) => route.fulfill({ json: { ...real, days } }));
  return puzzles[0]!;
}

/**
 * Open Furlcrum as today's first puzzle: its published day once Mewtex schedules it (found through
 * the catalog, never a hard-coded day), until then its level l2 served the same way.
 */
async function open(page: Page) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const found = await findGame(page.request, "seesaw");
  const slot = found ? await serveAsToday(page, page.request, "seesaw") : await serveLevelAsToday(page);
  await page.goto("/play/?p=1");
  return { game: page.frameLocator('iframe[title="Daily puzzle"]'), puzzle: slot.puzzle as Puzzle };
}

async function start(page: Page, game: FrameLocator) {
  await expect(game.getByRole("dialog", { name: "How to play Furlcrum" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await expect(game.locator(".kit-intro-rules li")).toHaveCount(3);
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  await settled(page);
}

const cat = (game: FrameLocator, c: number) => game.locator(`[data-place-item="${c}"]`);
const seat = (game: FrameLocator, s: number) => game.locator(`[data-place-target="seat-${s}"]`);
const checkButton = (game: FrameLocator) => game.getByRole("button", { name: /^Check the seesaw/ });

/** The fallback: tap a cat, then a seat (the empty seat, or the cat on it to swap). */
async function tapPlace(game: FrameLocator, c: number, s: number) {
  await cat(game, c).tap();
  await seat(game, s).locator(".empty-seat, [data-place-item]").first().tap();
}

/** Seat every cat as `seating` says (cat index per seat, -1 empty), one tap-place per seat. */
async function arrange(game: FrameLocator, seating: number[]) {
  for (const [s, c] of seating.entries()) {
    if (c < 0) continue;
    if ((await seat(game, s).locator(`[data-place-item="${c}"]`).count()) === 1) continue;
    await tapPlace(game, c, s);
    await expect(seat(game, s).locator(`[data-place-item="${c}"]`)).toHaveCount(1);
  }
}

/** The primary gesture: drag a cat onto a seat with the pointer. */
async function drag(page: Page, game: FrameLocator, c: number, s: number) {
  await settled(page);
  const from = (await cat(game, c).boundingBox())!;
  const to = (await seat(game, s).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 12, { steps: 3 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height - 20, { steps: 8 });
  await page.mouse.up();
}

/** Seatings that tip, all looking different, sorted so the first is far from balanced. */
function tipped(p: Puzzle, n: number): number[][] {
  const seen = new Set<string>();
  const out: number[][] = [];
  for (const s of allSeatings(p.weights.length)) {
    const t = tilt(p, toSeating(s));
    const key = s.map((c) => (c < 0 ? 0 : p.weights[c])).join(",");
    if (t === 0 || Math.abs(t) < 4 || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length === n) break;
  }
  return out;
}

test("Furlcrum: drag cats onto seats, check, resume, balance it and review", async ({ page }) => {
  test.setTimeout(60_000);
  const { game, puzzle } = await open(page);
  await start(page, game);
  expect(report(await measureDocument(gameFrame(page)))).toEqual([]);
  await expect(game.locator(".readout")).toHaveText("Not checked yet");
  await expect(game.locator(".tries-left")).toHaveText("4 checks left");

  // Drag the first cat onto the right end. Moving cats is free.
  await drag(page, game, 0, 5);
  await expect(seat(game, 5).locator('[data-place-item="0"]')).toHaveCount(1);
  await expect(game.locator(".rack .socket")).toHaveCount(1);
  await expect(game.locator(".tries-left")).toHaveText("4 checks left");
  await expect(checkButton(game)).toBeDisabled();

  // Check a tipped seesaw: it shows which way and by how much, and spends one check.
  const [wrong] = tipped(puzzle, 1);
  await arrange(game, wrong!);
  await checkButton(game).tap();
  const t = tilt(puzzle, toSeating(wrong!));
  await expect(game.locator(".readout b")).toHaveText(`Tips ${t < 0 ? "left" : "right"} by ${Math.abs(t)}`);
  await expect(game.locator(".tries-left")).toHaveText("3 checks left");
  // The same seesaw can't be checked twice.
  await expect(checkButton(game)).toBeDisabled();

  // Moving a cat clears the reading: the seesaw is not checked again until Check.
  const answer = solutions(puzzle)[0]!;
  const [s, c] = [...answer.entries()].find(([i, x]) => x >= 0 && wrong![i] !== x)!;
  await tapPlace(game, c, s);
  await expect(game.locator(".readout")).toHaveText("Not checked yet");

  // A reload mid-game skips the intro and keeps the cats and the check.
  await page.waitForTimeout(500);
  await page.reload();
  await expect(game.locator(".tries-left")).toHaveText("3 checks left", { timeout: 10_000 });
  await expect(seat(game, s).locator(`[data-place-item="${c}"]`)).toHaveCount(1);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await settled(page);

  // Balance it on the second check.
  await arrange(game, answer);
  await checkButton(game).tap();
  await expect(game.locator(".readout b").first()).toHaveText("Balanced");
  const sheet = results(page);
  await expect(sheet).toContainText("Solved in 2/4");
  await expect(sheet).toContainText("Great");
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await sharedBody(page)).toBe(`${t < 0 ? "⬅️" : "➡️"} ⚖️\n🐈 Every cat seated, not a wobble 🐾`);

  // The review: both checks, with each side's push, and the cats can't move any more.
  await collapseResults(page);
  const review = game.getByRole("region", { name: "Review" });
  await expect(review.locator(".review-check")).toHaveCount(2);
  await expect(review.locator(".review-check").nth(1)).toContainText("Balanced");
  await expect(game.locator(".dock")).toBeHidden();
  await expect(game.locator("[data-place-item]")).toHaveCount(0);
  expect(report(await measureDocument(gameFrame(page)))).toEqual([]);

  // Reopening the finished puzzle shows the review again and re-reports the same result.
  await page.reload();
  await expect(sheet).toContainText("Solved in 2/4");
  await expect(game.getByRole("region", { name: "Review" }).locator(".review-check")).toHaveCount(2);
  await expect(game.getByRole("dialog")).toHaveCount(0);
});

test("Furlcrum is knocked off after four tipped checks, and shows a way to balance it", async ({ page }) => {
  test.setTimeout(60_000);
  const { game, puzzle } = await open(page);
  await start(page, game);
  for (const s of tipped(puzzle, 4)) {
    await arrange(game, s);
    await checkButton(game).tap();
    await expect(game.locator(".check-log li").last()).toContainText("Tips");
  }
  const sheet = results(page);
  await expect(sheet).toContainText("Out of tries");
  await expect(sheet).toContainText("Knocked off");
  await collapseResults(page);
  const review = game.getByRole("region", { name: "Review" });
  await expect(review.getByRole("heading", { name: "One way to balance it" })).toBeVisible();
  await expect(review.locator(".readout b")).toHaveText("Balanced");
  await expect(review.locator(".review-check.wrong")).toHaveCount(4);
  expect(report(await measureDocument(gameFrame(page)))).toEqual([]);
});
