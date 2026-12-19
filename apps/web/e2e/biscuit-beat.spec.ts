import { type Frame, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  CALIBRATION_BEAT_MS,
  judgedStartMs,
  judgeSection,
  pawIndex,
  type Puzzle,
  restoreState,
  sectionNotes,
  type State,
  totalBeats,
} from "../../../games/biscuit-beat/src/logic";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

const STATE_KEY = "dg:v3:state:biscuit-beat";

interface Press {
  /** Song time (ms) as drawn by the tail. */
  at: number;
  key: "f" | "j";
}

/**
 * Inside the game frame: read the heard song time off the tail (bar index +
 * angle), then press F/J at the given song times. Tapping in time with what
 * is drawn must score purrfect: that is what makes the game fair muted.
 */
async function tapAlong(frame: Frame, presses: Press[], barMs: number) {
  return frame.evaluate(
    async ({ presses, barMs }) => {
      const ring = document.querySelector<SVGSVGElement>("svg.ring")!;
      const read = () => {
        const tr = document.querySelector(".tail")!.getAttribute("transform") ?? "rotate(0)";
        return (Number(ring.dataset.bar) + parseFloat(tr.slice("rotate(".length)) / 360) * barMs;
      };
      // Song time minus performance time; the latest frame read gives the largest (freshest) value.
      let offset = -Infinity;
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
        const v = read() - performance.now();
        if (Number.isFinite(v)) offset = Math.max(offset, v);
      }
      for (const { at, key } of presses) {
        const when = at - offset;
        const wait = when - performance.now() - 4;
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        while (performance.now() < when);
        document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      }
    },
    { presses, barMs },
  );
}

/** Presses for section `s`, kneading with the swapped paw on flips unless `ignoreFlip`. */
function pressesFor(puzzle: Puzzle, s: number, ignoreFlip = false): Press[] {
  const start = judgedStartMs(puzzle, s);
  return sectionNotes(puzzle, s).map((n) => ({
    at: start + n.t,
    key: (ignoreFlip ? n.shown : n.paw) === "L" ? "f" : "j",
  }));
}

/** A saved state with the first `count` sections kneaded perfectly. */
function perfectState(puzzle: Puzzle, count: number): State {
  return {
    v: 1,
    offsetMs: 0,
    sections: puzzle.sections.slice(0, count).map((_, s) => sectionNotes(puzzle, s).map((n) => [n.t, pawIndex(n.paw)])),
  };
}

/** Open Biscuit Beat as today, optionally with saved progress already on the device. */
async function open(page: Page, request: Parameters<typeof serveAsToday>[1], seed?: (puzzle: Puzzle) => State) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "biscuit-beat");
  const puzzle = manifest.puzzle as Puzzle;
  if (seed) {
    await page.addInitScript(
      ({ key, state }) => {
        if (window !== window.top || sessionStorage.getItem("seeded")) return;
        localStorage.setItem(key, JSON.stringify(state));
        sessionStorage.setItem("seeded", "1");
      },
      { key: STATE_KEY, state: seed(puzzle) },
    );
  }
  await page.goto("/play/?p=1");
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  const frame = () => page.frame({ url: /biscuit-beat/ })!;
  return { game, frame, puzzle, errors, barMs: 240_000 / puzzle.tempo };
}

const savedState = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null") as unknown, STATE_KEY);

test.describe("at 320x560", () => {
  test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

  test("Biscuit Beat: intro, tuning, purrfect taps in time with the tail, and resuming by pattern", async ({ page, request }) => {
    test.setTimeout(90_000);
    const { game, frame, puzzle, errors, barMs } = await open(page, request);
    const intro = game.getByRole("dialog", { name: "How to play Biscuit Beat" });
    await expect(intro).toBeVisible({ timeout: 10_000 });
    await expect(intro.getByRole("figure", { name: "Demo" })).toBeVisible();
    await game.getByRole("button", { name: "Start", exact: true }).tap();

    // Tuning: tap along with twelve pulses, exactly on the drawn beat.
    await expect(game.getByRole("heading", { name: "Calibrate your taps" })).toBeVisible();
    await game.getByRole("button", { name: "Calibrate", exact: true }).tap();
    await page.waitForTimeout(700);
    const beats = Array.from({ length: 12 }, (_, k) => k).filter((k) => k >= 2);
    await tapAlong(frame(), beats.map((k) => ({ at: k * CALIBRATION_BEAT_MS, key: k % 2 ? "j" : "f" })), CALIBRATION_BEAT_MS * 4);
    await expect(game.getByRole("heading", { name: "Calibrated" })).toBeVisible({ timeout: 10_000 });
    await expect(game.getByText(/^Spot on\./)).toBeVisible();
    await game.getByRole("button", { name: "Continue" }).tap();

    await expect(game.getByRole("heading", { name: "Ready to play" })).toBeVisible();
    expect(await game.locator("body").evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await game.getByRole("button", { name: "Start", exact: true }).tap();
    await expect(game.getByText("Pattern 1/6 · watch lap")).toBeVisible();
    await expect(game.getByText("New pattern: just watch this lap.")).toBeVisible();
    // Taps on the watch lap aren't scored.
    await game.getByRole("button", { name: "Pink pad, left (F key)" }).tap();
    await tapAlong(frame(), pressesFor(puzzle, 0), barMs);
    await expect(game.getByText(/^Pattern 2\/6/)).toBeVisible({ timeout: 10_000 });
    // Live feedback: the last on-beat tap reads "Perfect" with the shared purple paw.
    await expect(game.locator(".judge")).toHaveText("Perfect");
    await expect(game.locator(".judge .kit-mark.right")).toBeVisible();
    // Mid-take on a 320x560 phone: only the page scrolls, and the ring and both pads are on screen together.
    const fit = await game.locator("body").evaluate(() => {
      const doc = document.documentElement;
      return {
        frameScrolls: doc.scrollHeight > innerHeight + 1,
        innerScrollers: [...document.querySelectorAll("body *")].filter(
          (e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1,
        ).length,
      };
    });
    expect(fit).toEqual({ frameScrolls: false, innerScrollers: 0 });
    const viewport = page.viewportSize()!;
    for (const part of [game.locator("svg.ring"), game.locator(".pad-L"), game.locator(".pad-R")]) {
      const box = (await part.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
    }
    // The middle of the ring says what to do in plain words: pattern 2 opens on a watch lap.
    await expect(game.locator(".hub-word")).toHaveText("WATCH");
    await expect(game.locator(".hub-sub")).toHaveText("not scored");

    const saved = restoreState(await savedState(page), puzzle);
    expect(saved.offsetMs).not.toBeNull();
    expect(Math.abs(saved.offsetMs!)).toBeLessThan(10);
    const first = judgeSection(puzzle, 0, saved.sections[0]!);
    expect(first.extra).toBe(0);
    expect(first.hits.every((h) => h.grade === "purrfect")).toBe(true);

    // Reloading on the next pattern's watch lap: no intro, nothing lost, pattern 2 waits.
    await page.reload();
    await expect(game.getByRole("heading", { name: "Pattern 2 of 6 is next" })).toBeVisible({ timeout: 10_000 });
    await expect(game.getByRole("dialog")).toHaveCount(0);
    expect(restoreState(await savedState(page), puzzle).sections).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test("Biscuit Beat: a take with no taps is knocked off and still reviews every pattern", async ({ page, request }) => {
    const { game } = await open(page, request, (p) => ({ v: 1, offsetMs: 0, sections: p.sections.map(() => []) }));
    await expect(results(page)).toContainText("Knocked off", { timeout: 10_000 });
    await expect(results(page)).toContainText("0% on the beat");
    await collapseResults(page);
    // The review is about the take; the results sheet alone shows the score, tier and Mewtex's line.
    const review = game.getByRole("region", { name: "Your result" });
    await expect(review.getByRole("heading", { name: "Your timing" })).toBeVisible();
    await expect(review).not.toContainText("0% on the beat");
    await expect(review).not.toContainText(/knocked off/i);
    await expect(game.locator(".sec-row")).toHaveCount(6);
    // The review is taller than the screen: the frame grows to fit it and the host page scrolls,
    // with nothing scrolling inside the game.
    const layout = () => game.locator("body").evaluate(() => ({
      framed: document.documentElement.scrollHeight <= innerHeight + 1,
      innerScrollers: [...document.querySelectorAll("*")].filter(
        (e) => ["auto", "scroll"].includes(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight,
      ).length,
      wide: document.documentElement.scrollWidth > innerWidth,
    }));
    await expect.poll(layout).toEqual({ framed: true, innerScrollers: 0, wide: false });
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight > innerHeight)).toBe(true);
  });
});

test.describe("at 390x830", () => {
  test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

  test("Biscuit Beat: the last pattern played live, SWAP ignored, scored, shared and reviewed", async ({ page, request }) => {
    test.setTimeout(60_000);
    const { game, frame, puzzle, errors, barMs } = await open(page, request, (p) => perfectState(p, 5));

    await expect(game.getByRole("heading", { name: "Pattern 6 of 6 is next" })).toBeVisible({ timeout: 10_000 });
    await expect(game.getByRole("dialog")).toHaveCount(0);
    await game.getByRole("button", { name: "Continue" }).tap();
    // Tap every print on its own side, even on SWAP laps: those laps score nothing.
    await tapAlong(frame(), pressesFor(puzzle, 5, true), barMs);

    const sheet = results(page);
    await expect(sheet).toContainText(/\d+% on the beat/, { timeout: 10_000 });
    // One row per pattern, one square per lap: five perfect patterns, then SWAP laps lost.
    const rows = (await sharedBody(page))!.split("\n");
    expect(rows.slice(0, 5)).toEqual(Array(5).fill("🐾 🟪🟪🟪🟪"));
    expect(rows[5]).toMatch(/^🐾 ⬛[🟪🟧]⬛[🟪🟧]$/u);
    await collapseResults(page);

    const review = game.getByRole("region", { name: "Your result" });
    await expect(review).toContainText("Swap laps: 42/54 taps on the correct side.");
    const last = review.locator(".sec-row").nth(5);
    await expect(last.locator(".lap.flip")).toHaveText(["Swap 0%", "Swap 0%"]);
    await expect(review.locator(".tally")).toContainText("Perfect");
    // Shared marks beside each grade: paw for Perfect, ~ for Good and OK, X for Miss and extra taps.
    await expect(review.locator(".tally li .kit-mark")).toHaveCount(5);
    for (const [cls, verdict] of [["t-purrfect", "right"], ["t-good", "close"], ["t-sloppy", "close"], ["t-miss", "wrong"], ["t-extra", "wrong"]]) {
      await expect(review.locator(`.tally .${cls} .kit-mark.${verdict}`)).toHaveCount(1);
    }
    await expect(review.getByRole("img", { name: /^Timing of all 108 beats/ })).toBeVisible();
    expect(totalBeats(puzzle)).toBe(108);

    // Reopening shows the review again and re-reports the same result.
    await page.reload();
    await expect(review).toBeVisible({ timeout: 10_000 });
    await expect(results(page)).toContainText(/\d+% on the beat/);
    await expect(game.locator(".pads")).toBeHidden();
    expect(errors).toEqual([]);
  });

});
