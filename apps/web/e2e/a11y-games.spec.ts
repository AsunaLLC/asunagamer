import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { axeViolations } from "./axe";
import { expect, test } from "./fixtures";
import { FINISHED_BOARDS } from "./mobile-finish";
import { finishBlindly, gameFrame, PHONES } from "./mobile";
import { FROZEN_NOW, queuedDayFiles, serveAsToday } from "./queue";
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
const PENDING: { rule: string; target: RegExp; games?: string[]; why: string }[] = [];

const pending = (id: string, line: string) =>
  PENDING.some((p) => line.startsWith(`${p.rule} `) && p.target.test(line) && (!p.games || p.games.includes(id)));

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));

function scheduledGames(): Set<string> {
  const ids = new Set<string>();
  for (const file of queuedDayFiles()) {
    const day = JSON.parse(readFileSync(`${root("content/daily/")}${file}`, "utf8")) as { puzzles: { game: string }[] };
    for (const p of day.puzzles) ids.add(p.game);
  }
  return ids;
}

/** Every game with a level library: all playable games. */
function allGames(): string[] {
  return readdirSync(root("content/levels/")).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")).sort();
}

const scheduled = scheduledGames();

const levelPuzzle = (id: string): unknown =>
  (JSON.parse(readFileSync(root(`content/levels/${id}.json`), "utf8")) as { levels: { id: string; puzzle: unknown }[] }).levels.find((l) => l.id === "l1")!.puzzle;
const maxTries = (id: string): number =>
  (JSON.parse(readFileSync(root(`games/${id}/package.json`), "utf8")) as { purrhaps: { maxTries: number } }).purrhaps.maxTries;

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

test.describe("games: axe", () => {
  test.use({ ...PHONES.iphone, isMobile: true, hasTouch: true });

  for (const id of allGames()) {
    const daily = scheduled.has(id);
    const frame = daily ? 'iframe[title="Daily puzzle"]' : 'iframe[title="Random game"]';
    const known = KNOWN[id] ?? {};
    for (const [state, rules] of Object.entries(known)) {
      for (const [rule, why] of Object.entries(rules)) test.fixme(`${id}: ${state}: ${rule}: ${why}`, () => {});
    }

    const expectAccessible = async (page: Page, state: State) => {
      const found = (await axeViolations(page, { include: [frame], disable: known[state] })).filter((line) => !pending(id, line));
      expect(found, `${id} ${state}`).toEqual([]);
    };

    const open = async (page: Page, finished = false) => {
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
        const board = finished ? FINISHED_BOARDS[id]?.(levelPuzzle(id), maxTries(id)) : undefined;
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
