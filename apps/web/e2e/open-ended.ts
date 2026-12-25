/** Helpers for the open-ended puzzles: no limit on moves, "Show answer" as the way out. */
import { expect, type FrameLocator, type Page } from "@playwright/test";
import type { PuzzleResult } from "@purrhaps/core";

/** The finished daily results saved on this device. */
export const storedResults = (page: Page) =>
  page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("dg:v3:results") ?? "{}")) as PuzzleResult[]);

/** Save a board for a daily puzzle as if the player left it there. Call it before the page opens. */
export async function leaveBoard(page: Page, puzzleId: string, state: unknown): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      if (window === window.top && localStorage.getItem(key!) === null) localStorage.setItem(key!, value!);
    },
    [`dg:v3:state:${puzzleId}`, JSON.stringify(state)],
  );
}

export const showAnswer = (game: FrameLocator) => game.locator(".kit-giveup-ask");

/** Ask for the answer, change your mind (nothing happens), then ask again and confirm. */
export async function giveUpTwice(page: Page, game: FrameLocator): Promise<void> {
  const ask = showAnswer(game);
  const confirm = game.getByRole("group", { name: /Show the answer and end this puzzle/ });
  expect((await ask.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await ask.click();
  await expect(confirm).toBeVisible();
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await confirm.getByRole("button", { name: "Keep playing" }).click();
  await expect(confirm).toBeHidden();
  expect(await storedResults(page)).toEqual([]);
  await ask.click();
  await confirm.getByRole("button", { name: "Show answer" }).click();
}
