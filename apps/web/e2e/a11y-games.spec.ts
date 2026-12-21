import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { APIRequestContext, Page } from "@playwright/test";
import { levelManifestPath } from "@purrhaps/core";
import { axeViolations } from "./axe";
import { expect, test } from "./fixtures";
import { FINISHED_BOARDS } from "./mobile-finish";
import { finishBlindly, gameFrame, PHONES } from "./mobile";
import { findGame, FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";

/*
 * The games accessibility audit: axe-core (WCAG 2.2 A and AA) on every game's
 * intro, first screen and finished review, on a phone. Only the game's own
 * frame is checked; the host page has its own audit. Scheduled games open as
 * today's puzzle, the rest as a random-game level.
 *
 * A known per-game problem goes in KNOWN as `test.fixme` until its fix lands;
 * remove the entry when the game is fixed. Never add a new game to it.
 */

type State = "intro" | "play" | "review";

/** Per-game, per-state axe rules waiting on an approved fix: `{ "game-id": { review: { "color-contrast": "why" } } }`. */
const KNOWN: Record<string, Partial<Record<State, Record<string, string>>>> = {};

/**
 * Findings waiting on a design decision, matched by rule and target so the
 * rest of the rule still runs everywhere. Each says why; remove it with the fix.
 */
const PENDING: { rule: string; target: RegExp; games?: string[]; why: string }[] = [
  {
    rule: "color-contrast",
    // Only white on the old brand purple (and its anti-aliased neighbour mid-fade), nothing else.
    target: /foreground color: #ffffff, background color: #7[bc]5[cd]ff\b/,
    why: "white on the old --pp-purple #7b5cff (4.35:1); the shared token moves to #7454f7 (4.8:1). Remove once it lands.",
  },
];

const pending = (id: string, line: string) =>
  PENDING.some((p) => line.startsWith(`${p.rule} `) && p.target.test(line) && (!p.games || p.games.includes(id)));

/** Every game bundle in the repo (code, not content): the folders under games/ with a purrhaps block. */
function allGames(): string[] {
  const dir = fileURLToPath(new URL("../../../games/", import.meta.url));
  return readdirSync(dir)
    .filter((id) => {
      try {
        return Boolean((JSON.parse(readFileSync(`${dir}${id}/package.json`, "utf8")) as { purrhaps?: unknown }).purrhaps);
      } catch {
        return false;
      }
    })
    .sort();
}

/** Level l1 as the built CDN serves it, wherever the content came from. */
async function levelOne(request: APIRequestContext, id: string): Promise<{ puzzle: unknown; maxTries: number }> {
  const res = await request.get(`/cdn/${levelManifestPath(id, "l1")}`);
  if (!res.ok()) throw new Error(`${id} l1: HTTP ${res.status()}`);
  const { puzzle } = (await res.json()) as { puzzle: { puzzle: unknown; maxTries: number } };
  return { puzzle: puzzle.puzzle, maxTries: puzzle.maxTries };
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

test.describe("games: axe", () => {
  test.use({ ...PHONES.iphone, isMobile: true, hasTouch: true });

  for (const id of allGames()) {
    // Scheduled games open as today's puzzle, the rest as random-game level l1 (decided per test, from the catalog).
    let frame = 'iframe[title="Daily puzzle"]';
    const known = KNOWN[id] ?? {};
    for (const [state, rules] of Object.entries(known)) {
      for (const [rule, why] of Object.entries(rules)) test.fixme(`${id}: ${state}: ${rule}: ${why}`, () => {});
    }

    const expectAccessible = async (page: Page, state: State) => {
      // Let fades and slides finish (looping demo animations aside), so contrast is read on settled colours.
      await page.frameLocator(frame).locator("body").evaluate(() =>
        Promise.race([
          Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
          new Promise((done) => setTimeout(done, 3000)),
        ]),
      );
      const found = (await axeViolations(page, { include: [frame], disable: known[state] })).filter((line) => !pending(id, line));
      expect(found, `${id} ${state}`).toEqual([]);
    };

    const open = async (page: Page, finished = false) => {
      const daily = (await findGame(page.request, id)) !== null;
      frame = daily ? 'iframe[title="Daily puzzle"]' : 'iframe[title="Random game"]';
      if (daily) {
        const slot = await serveAsToday(page, page.request, id);
        const board = finished ? FINISHED_BOARDS[id]?.(slot.puzzle, slot.maxTries) : undefined;
        if (board !== undefined) {
          await page.addInitScript(([key, json]) => {
            if (window === window.top) localStorage.setItem(key, json);
          }, [`dg:v3:state:${slot.puzzleId}`, JSON.stringify(board)] as const);
          await page.goto("/play/?p=1");
          return null;
        }
        await page.goto("/play/?p=1");
      } else {
        const level = finished && FINISHED_BOARDS[id] ? await levelOne(page.request, id) : null;
        const board = level ? FINISHED_BOARDS[id]!(level.puzzle, level.maxTries) : undefined;
        if (board !== undefined) {
          await page.addInitScript(([key, json]) => {
            if (window === window.top) localStorage.setItem(key, json);
          }, [`dg:spin:v1:board:${id}/l1`, JSON.stringify(board)] as const);
          await page.goto(`/spin/?game=${id}&level=l1`);
          return null;
        }
        await page.goto(`/spin/?game=${id}&level=l1`);
      }
      const start = page.frameLocator(frame).getByRole("button", { name: "Start", exact: true });
      await expect(start).toBeVisible({ timeout: 15_000 });
      return start;
    };

    test(`${id}: intro and first screen`, async ({ page }) => {
      const start = (await open(page))!;
      await expectAccessible(page, "intro");
      await start.tap();
      await expect(start).toBeHidden();
      // axe skips inert content: wait until the intro has let go of the board.
      const game = page.frameLocator(frame);
      await expect(game.getByRole("dialog")).toHaveCount(0);
      await expect(game.locator("[inert]")).toHaveCount(0);
      await expectAccessible(page, "play");
    });

    test(`${id}: finished review`, async ({ page }) => {
      test.setTimeout(150_000);
      const start = await open(page, true);
      if (start) {
        await start.tap();
        const finished = () => results(page).isVisible();
        expect(await finishBlindly(page, gameFrame(page), finished, 200), `${id} never finished`).toBe(true);
      }
      await expect(results(page)).toBeVisible({ timeout: 15_000 });
      await collapseResults(page);
      await expectAccessible(page, "review");
    });
  }
});
