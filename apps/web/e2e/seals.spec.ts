import type { FrameLocator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { results } from "./results";

/*
 * game-kit's landInTurn stamps a paw seal on every right answer as it lands: it hangs off the
 * answer's top-right corner and stamps in scaled up. On a phone that must never widen the game's
 * page (a review that slides sideways under a finger). Restored boards don't replay the landing,
 * so each game here is played live to a finish with every answer right, and the game's page width
 * is sampled on every frame from the final check until the results are up.
 */

test.use({ hasTouch: true, isMobile: true });

/** Install in the game frame: the most the page got wider than the screen, and how many frames were seen. */
function sampleWidth() {
  if (window === window.top) return;
  const w = window as unknown as { __wide: number; __frames: number; __sampling: boolean };
  w.__wide = 0;
  w.__frames = 0;
  w.__sampling = false;
  const tick = () => {
    if (w.__sampling) {
      w.__frames++;
      const root = document.documentElement;
      w.__wide = Math.max(w.__wide, root.scrollWidth - root.clientWidth);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const frameState = (page: Page) =>
  page.frames()[1]!.evaluate(() => {
    const w = window as unknown as { __wide: number; __frames: number };
    const root = document.documentElement;
    return { wide: w.__wide, frames: w.__frames, now: root.scrollWidth - root.clientWidth, seals: document.querySelectorAll(".kit-seal").length };
  });

const startSampling = (page: Page) => page.frames()[1]!.evaluate(() => ((window as unknown as { __sampling: boolean }).__sampling = true));

type Play = (game: FrameLocator, puzzle: unknown) => Promise<void>;

const GAMES: Record<string, { play: Play; check: (game: FrameLocator) => Promise<void> }> = {
  purrlap: {
    play: async (game, puzzle) => {
      const items = (puzzle as { items: { in: boolean[] }[] }).items;
      for (const [i, item] of items.entries()) {
        const toggles = game.locator(".row").nth(i).locator("button");
        if (item.in.every((x) => !x)) await toggles.nth(3).tap();
        else for (const [r, inside] of item.in.entries()) if (inside) await toggles.nth(r).tap();
      }
    },
    check: async (game) => {
      const check = game.locator(".kit-btn.pounce");
      await check.tap(); // arms the one check
      await check.tap();
    },
  },
  "tabby-of-contents": {
    play: async (game, puzzle) => {
      for (const [i, article] of (puzzle as { articles: { title: string }[] }).articles.entries()) {
        await game.locator("[data-place-item]").filter({ hasText: article.title }).first().tap();
        await game.locator(`[data-place-target="card-${i}"]`).locator(".slot, [data-place-item]").first().tap();
      }
    },
    check: async (game) => {
      const check = game.getByRole("button", { name: /^(Check how many cards are right|Lock in your last check)/ });
      await check.tap();
      await check.tap();
    },
  },
  purrjury: {
    play: async (game, puzzle) => {
      const { answerOf } = await import("../../../games/purrjury/src/logic");
      const p = puzzle as Parameters<typeof answerOf>[0];
      const right = answerOf(p);
      for (const [i, name] of p.cats.entries()) {
        await game.getByRole("button", { name: `${name} is ${(right.liars >> i) & 1 ? "lying" : "truthful"}` }).tap();
      }
      await game.getByRole("button", { name: `${p.cats[right.culprit]} did it` }).tap();
    },
    check: async (game) => {
      const accuse = game.getByRole("button", { name: /^Accuse/ });
      await accuse.tap();
      await accuse.tap();
    },
  },
};

for (const [id, { play, check }] of Object.entries(GAMES)) {
  for (const width of [320, 360, 390]) {
    test(`${id}: right answers' seals stay on a ${width}px screen as they land`, async ({ page }) => {
      await page.clock.setFixedTime(FROZEN_NOW);
      await page.setViewportSize({ width, height: 700 });
      await page.addInitScript(sampleWidth);
      const slot = await serveAsToday(page, page.request, id);
      await page.goto("/play/?p=1");
      const game = page.frameLocator('iframe[title="Daily puzzle"]');
      await game.getByRole("button", { name: "Start", exact: true }).tap();
      await play(game, slot.puzzle);
      await startSampling(page);
      await check(game);
      await expect(results(page)).toBeVisible({ timeout: 15_000 });
      const state = await frameState(page);
      expect(state.seals, "right answers landed with seals").toBeGreaterThan(0);
      expect(state.frames, "the landing was sampled frame by frame").toBeGreaterThan(20);
      expect(state.wide, "widest the game's page got while the seals landed").toBe(0);
      expect(state.now, "the game's page once landed").toBe(0);
    });
  }
}
