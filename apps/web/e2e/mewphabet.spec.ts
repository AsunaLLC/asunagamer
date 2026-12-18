import { readFileSync } from "node:fs";
import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { catalogPath, type DailyManifest, levelManifestPath, type LevelManifest, manifestPath } from "@purrhaps/core";
import { answerOf, type Puzzle } from "../../../games/mewphabet/src/logic";
import { settled } from "./layout";
import { catalog, FROZEN_NOW, manifest, TODAY } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

// The smallest supported phone, so overflow and touch-target problems show up here first.
test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

// Mewphabet isn't in the daily queue yet, so the specs serve its first level as today's first puzzle.
const library = JSON.parse(readFileSync(new URL("../../../content/levels/mewphabet.json", import.meta.url), "utf8")) as {
  levels: { id: string; puzzle: unknown }[];
};
const LEVEL = library.levels[0]!;
const PUZZLE = LEVEL.puzzle as Puzzle;
const ANSWER = answerOf(PUZZLE);
const word = (i: number) => PUZZLE.newWords[i]!.toUpperCase();

async function openToday(page: Page) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const res = await page.request.get(`/cdn/${levelManifestPath("mewphabet", LEVEL.id)}`);
  expect(res.ok()).toBe(true);
  const level = (await res.json()) as LevelManifest;
  const today = await manifest(page.request, TODAY);
  const puzzles = [level.puzzle, ...today.puzzles.filter((p) => p.game.id !== "mewphabet")].slice(0, 3).map((p, i) => ({ ...p, slot: i + 1 }));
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
  await page.goto("/");
  await page.locator("section.today").getByRole("link", { name: "Play", exact: true }).tap();
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await expect(game.getByRole("dialog", { name: "How to play Mewphabet" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await game.getByRole("button", { name: "Start" }).tap();
  await settled(page);
  return { game, puzzleId: puzzles[0]!.puzzleId ?? "mewphabet" };
}

const gap = (game: FrameLocator, g: number) => game.locator(`[data-place-target="gap-${g}"]`);
const card = (game: FrameLocator, i: number) => game.locator(`[data-place-item="${i}"]`);
const row = (game: FrameLocator, i: number) => game.locator(".page .row").nth(i);

/**
 * The primary gesture: drag a word card into a gap with the pointer. Gaps open into 44px drop slots once the
 * drag starts, so the target is measured after lifting; the page edge-scrolls to reach it.
 */
async function drag(page: Page, game: FrameLocator, i: number, to: number | "tray") {
  const source = card(game, i);
  await source.scrollIntoViewIfNeeded();
  await settled(page);
  const from = (await source.boundingBox())!;
  const target = to === "tray" ? game.locator(".dock") : gap(game, to);
  const screen = page.viewportSize()!.height;
  const visibleTop = await page.locator(".topbar").evaluate((el) => el.getBoundingClientRect().bottom);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 4, from.y + from.height / 2 - 12, { steps: 3 });
  await expect(game.locator("#app.kit-place-active")).toHaveCount(1);
  for (let n = 0; n < 200; n++) {
    const box = (await target.boundingBox())!;
    const y = box.y + Math.min(box.height / 2, 20);
    if (y > visibleTop + 70 && y < screen - 70) {
      await page.mouse.move(box.x + box.width / 2, y, { steps: 6 });
      await settled(page);
      const still = (await target.boundingBox())!;
      await page.mouse.move(still.x + still.width / 2, still.y + Math.min(still.height / 2, 20), { steps: 2 });
      break;
    }
    await page.mouse.move(160, y <= visibleTop + 70 ? visibleTop + 10 : screen - 10, { steps: 2 });
    await page.waitForTimeout(40);
  }
  await page.mouse.up();
}

/** The fallback: tap a card, then the gap's "File here" slot. */
async function tapFile(game: FrameLocator, i: number, to: number) {
  await card(game, i).tap();
  await gap(game, to).getByRole("button", { name: /^File here/ }).tap();
}

const noOverflow = (game: FrameLocator) => game.locator("html").evaluate((el) => el.scrollWidth - el.clientWidth);

test("Mewphabet: compare rows, drag words into gaps, resume, submit once and review", async ({ page }) => {
  test.setTimeout(90_000);
  const { game, puzzleId } = await openToday(page);
  expect(await noOverflow(game)).toBe(0);
  await expect(game.locator(".rack [data-place-item]")).toHaveCount(5);
  await expect(game.locator(".drop:visible")).toHaveCount(0); // gaps stay thin until a word is held

  // Compare two rows: the first difference lights up and the clue is noted.
  await row(game, 0).tap();
  await expect(row(game, 0)).toHaveAttribute("aria-pressed", "true");
  await row(game, 1).tap();
  await expect(game.locator(".clues .clue")).toHaveCount(1);
  await expect(game.getByLabel("E comes before L")).toBeVisible();
  await expect(game.locator(".page .ch.diff")).toHaveCount(2);

  // Drag: the primary gesture.
  await drag(page, game, 0, ANSWER[0]!);
  await expect(gap(game, ANSWER[0]!).locator("[data-place-item]")).toHaveText(word(0));
  // Tap, then a gap.
  await tapFile(game, 1, ANSWER[1]!);
  await expect(gap(game, ANSWER[1]!).locator("[data-place-item]")).toHaveText(word(1));

  // Keyboard: Enter picks a word up, Enter on a gap files it.
  await card(game, 2).focus();
  await page.keyboard.press("Enter");
  await expect(card(game, 2)).toHaveAttribute("aria-pressed", "true");
  await gap(game, ANSWER[2]!).getByRole("button", { name: /^File here/ }).focus();
  await page.keyboard.press("Enter");
  await expect(gap(game, ANSWER[2]!).locator("[data-place-item]")).toHaveText(word(2));

  // A reload mid-game skips the intro and keeps the filed words and the clue.
  const saved = () => page.evaluate((id) => localStorage.getItem(`dg:v3:state:${id}`) ?? "", puzzleId);
  await expect.poll(saved).toContain(`[${ANSWER[0]},${ANSWER[1]},${ANSWER[2]},null,null]`);
  await page.reload();
  await expect(gap(game, ANSWER[2]!).locator("[data-place-item]")).toHaveText(word(2));
  await settled(page);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.locator(".clues .clue")).toHaveCount(1);

  const submit = game.getByRole("button", { name: /^Submit/ });
  await expect(submit).toBeDisabled();
  // Word 3 goes in a wrong gap, then is dragged back to the tray and refiled: moving is free.
  const wrong = ANSWER.includes(ANSWER[3]! + 1) ? 0 : ANSWER[3]! + 1;
  await tapFile(game, 3, wrong);
  await drag(page, game, 3, "tray");
  await expect(game.locator(".rack").getByRole("button", { name: word(3) })).toBeVisible();
  await tapFile(game, 3, wrong);
  await tapFile(game, 4, ANSWER[4]!);

  // One submission: the first tap arms, the second locks it in.
  await submit.tap();
  await expect(game.getByText("You only submit once")).toBeVisible();
  await game.getByRole("button", { name: "Submit: final answer" }).tap();

  const sheet = results(page);
  await expect(sheet).toContainText("4/5 filed");
  await expect(sheet).toContainText("Good");
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  const order = PUZZLE.newWords.map((w, i) => ({ w, i })).sort((a, b) => (a.w < b.w ? -1 : 1));
  const marks = order.map(({ i }) => (i === 3 ? "⬛" : "🟪")).join("");
  expect(await sharedBody(page)).toBe(`${marks}\nFiled in Mewtex's alphabet`);

  // Reopening shows the review: marks on the page, where the missed word goes, and the secret alphabet.
  await page.reload();
  await expect(sheet).toContainText("4/5 filed");
  await expect(game.locator(".page .card.filed.hit")).toHaveCount(4);
  await settled(page);
  await collapseResults(page);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.locator(".page .card.filed.miss")).toHaveCount(1);
  await expect(gap(game, ANSWER[3]!)).toHaveCount(0); // gaps are no longer drop targets
  await expect(game.locator(".page .card.answer")).toHaveText(new RegExp(word(3)));
  await expect(game.getByLabel(/^Mewtex's alphabet/)).toBeVisible();
  await expect(game.locator(".kit-verdict.wrong")).toContainText(`Your pick: `);
  await expect(game.locator(".dock")).toBeHidden();
  expect(await noOverflow(game)).toBe(0);
});

test("Mewphabet is knocked off under two right, and shows where every word goes", async ({ page }) => {
  const { game } = await openToday(page);
  // Everything at the top of the page: at most one can be right.
  for (let i = 0; i < 5; i++) await tapFile(game, i, 0);
  await game.getByRole("button", { name: /^Submit/ }).tap();
  await game.getByRole("button", { name: "Submit: final answer" }).tap();
  const sheet = results(page);
  const right = ANSWER.filter((g) => g === 0).length;
  await expect(sheet).toContainText(`${right}/5 filed`);
  await expect(sheet).toContainText("Knocked off");
  expect(await sharedBody(page)).toContain("😿");
  await collapseResults(page);
  await expect(game.locator(".page .card.answer")).toHaveCount(5 - right);
});
