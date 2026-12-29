import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { boardOf, brokenClues, type Puzzle } from "../../../games/catwalk/src/logic";
import { routesMatching } from "../../../games/catwalk/src/solver";
import { sharedBody } from "./share";
import { giveUpTwice, showAnswer, storedResults } from "./open-ended";
import { findGame, FROZEN_NOW, manifest, reloadAfterSave as reloadPuzzle, serveAsToday, TODAY } from "./queue";
import { settled } from "./layout";
import { collapseResults, results } from "./results";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

/** Open a game as today's first puzzle, wherever the queue put it. */
async function openGame(page: Page, title: string) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const slot = await serveAsToday(page, page.request, title);
  await page.goto("/");
  await page.locator("section.today").getByRole("link", { name: "Play", exact: true }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  return { frame: page.frameLocator("iframe"), day: TODAY, slot };
}

async function reloadAfterSave(page: Page, _day?: number) {
  const id = await page.locator("main[data-puzzle-id]").getAttribute("data-puzzle-id");
  await reloadPuzzle(page, id!);
}

/** A real one-finger touchscreen (Playwright only taps), so touch-action and scrolling apply. */
async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number }[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  return {
    down: (x: number, y: number) => send("touchStart", [{ x, y }]),
    move: (x: number, y: number) => send("touchMove", [{ x, y }]),
    up: () => send("touchEnd", []),
  };
}

async function verifyResult(page: Page, score: string) {
  const sheet = results(page);
  await expect(sheet).toContainText(score);
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  await page.reload();
  await expect(sheet).toContainText(score);
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  // Puzzle 2 is up next.
  await expect(sheet.getByRole("link", { name: /^Next: / })).toBeVisible();
  await collapseResults(page);
  await page.getByRole("link", { name: "Purrhaps" }).tap();
  const first = page.locator("section.today .day-list li").first();
  await expect(first).toContainText(score);
  await expect(page.locator("section.today").getByRole("link", { name: "Play next" })).toBeVisible();
}

/** The share body saved with today's puzzle (the app never shows emoji; it goes out only in share text). */
const savedShareBody = sharedBody;

/** Reopen today's finished first puzzle from the landing page's list. */
async function viewBoard(page: Page) {
  await page.locator("section.today").getByRole("link", { name: /^Puzzle 1:/ }).tap();
}

test("Time Warp opens on its intro, reorders via drag and reviews both orders", async ({ page }) => {
  const { frame, day } = await openGame(page, "Time Warp");
  await expect(frame.getByRole("dialog", { name: "How to play Time Warp" })).toBeVisible({ timeout: 10_000 });
  await frame.getByRole("button", { name: "Start" }).tap();
  const cards = frame.locator(".order-card");
  await expect(cards).toHaveCount(8);
  const secondLabel = await cards.nth(1).locator(".order-label").innerText();
  const firstBox = (await cards.first().boundingBox())!;
  const secondBox = (await cards.nth(1).boundingBox())!;
  await page.mouse.move(secondBox.x + secondBox.width * 0.35, secondBox.y + secondBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(firstBox.x + firstBox.width * 0.35, firstBox.y + firstBox.height * 0.25, { steps: 8 });
  // Live reflow ranks the dragged item #1 before release.
  await expect(cards.nth(1).locator(".rank")).toHaveText("1");
  await expect(cards.first().locator(".rank")).toHaveText("2");
  await page.mouse.up();
  await reloadAfterSave(page, day);
  await expect(cards.first()).toContainText(secondLabel);
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  // Time Warp takes two submissions; the dealt order is never right.
  await frame.getByText("Submit order").tap();
  await frame.getByText("Submit order").tap();
  // The starting shuffle comes from the puzzle's content, so read the result line back:
  // unsorted after both submissions, it says how close it got instead of a score.
  await expect(results(page)).toContainText(/\d\/8 in the right spot/);
  const label = (await results(page).textContent())!.match(/\d\/8 in the right spot/)![0];
  await expect(results(page)).not.toContainText("Score 0");

  // Reopening the finished puzzle restores the review: real timeline with dates, then the player's order.
  await page.reload();
  const review = frame.getByRole("region", { name: "Your result" });
  // The restored game re-sends its result as the review renders; the first result stands.
  await expect(review).toContainText("Real timeline");
  // The results sheet owns the score line; the review doesn't repeat it.
  await expect(review).not.toContainText(label);
  await collapseResults(page);
  const rows = review.locator(".tw-row");
  await expect(rows).toHaveCount(8);
  await expect(rows.first()).toContainText("Nov 22, 1995");
  await expect(rows.first()).toContainText("Toy Story");
  await expect(rows.first()).toContainText(/you put\s*#\d/);
  await review.getByRole("tab", { name: "Your order" }).tap();
  await expect(rows.first()).toContainText(secondLabel);
  await expect(review).not.toContainText(/out of place|pairs?\b/);
  await expect(frame.locator(".order-card")).toHaveCount(0);

  await page.reload();
  await verifyResult(page, label);
  await viewBoard(page);
  const share = await savedShareBody(page);
  expect(share).toMatch(/^\S+ Time Warp\n[🟪🟧⬛]{8}(\n[🟪🟧⬛]{8})?\n.+ 🐾$/u);
  expect(share).not.toContain(secondLabel);
});

test("Price Check opens on its intro, restores a partial receipt and wins without exact prices", async ({ page }) => {
  const { frame, day, slot } = await openGame(page, "Price Check");
  // The basket comes from the day's payload.
  const { items } = slot.puzzle as { items: { cents: number }[] };
  await frame.getByRole("button", { name: "Start" }).tap();
  // One guess per item, so there are no paws to count: just the item number.
  await expect(frame.getByText("Item 1 of 5")).toBeVisible();
  await expect(frame.locator(".lives, .kit-lives")).toHaveCount(0);
  // Four exact prices and one at double the price (0%) still reach the 80% Good bar.
  const guesses = items.map((item, i) => ((i === 4 ? item.cents * 2 : item.cents) / 100).toFixed(2));
  for (const [i, guess] of guesses.entries()) {
    await frame.getByRole("textbox").fill(guess);
    await frame.getByRole("button", { name: "Check price" }).tap();
    if (i === 0) await reloadAfterSave(page, day);
    await expect(frame.locator(".receipt").nth(i + 1)).toContainText(i === 4 ? "0.0%" : "100.0%");
  }
  await expect(frame.getByRole("columnheader", { name: "Guess" })).toBeAttached();
  // Each accuracy pill carries the shared mark: a paw for spot on, an X for off.
  await expect(frame.locator(".receipt").nth(1).getByRole("img", { name: "Right" })).toBeAttached();
  await expect(frame.locator(".receipt").nth(5).getByRole("img", { name: "Wrong" })).toBeAttached();
  // The results sheet carries the score and Mewtex's reaction; the game shows only the receipt.
  await expect(frame.getByRole("heading", { name: "Your guesses vs. the real prices" })).toBeAttached();
  await expect(frame.locator("main")).not.toContainText("80.0% accuracy");
  await verifyResult(page, "80.0% accuracy");
  await viewBoard(page);
  await expect(page.frameLocator("iframe").locator(".receipt")).toHaveCount(6);
});

test("Odd One Out locks in one pick per round across reloads and reviews every round", async ({ page }) => {
  const { frame: game, day } = await openGame(page, "Odd One Out");
  await game.getByRole("button", { name: "Start" }).tap();
  const picks = ["Fennec", "June", "Bergen", "Fe", "Rotorcraft", "Triton"];
  for (const [i, name] of picks.entries()) {
    const item = game.getByRole("button", { name, exact: true });
    await item.tap();
    await expect(item).toHaveAttribute("aria-pressed", "true");
    await game.getByRole("button", { name: "Lock in" }).tap();
    // Every round is played: Mewtex reacts (a line on the first move), but never counts down lives.
    if (i === 0) await expect(page.locator(".perch-bubble")).toHaveClass(/\bvisible\b/);
    if (i < 5) await expect(page.locator(".perch-bubble")).not.toContainText(/life|lives|running low/i);
    if (i === 0) await reloadAfterSave(page, day);
    if (i < 5) await game.getByText("Next round").tap();
  }
  await verifyResult(page, "5/6 misfits");
  await viewBoard(page);
  // Spoiler-free share card: one mark per round.
  expect(await savedShareBody(page)).toBe("🐾⬛🐾🐾🐾🐾");
  await collapseResults(page);
  await expect(game.getByRole("img", { name: "5 right, 1 wrong" })).toBeVisible();
  const rounds = game.getByRole("list", { name: "All rounds" }).locator(".review-round");
  await expect(rounds).toHaveCount(6);
  await expect(rounds.nth(1)).toContainText("You picked June. The odd one out was August.");
  await expect(rounds.nth(1)).toContainText("Months with 30 days");
});

test.describe("Odd One Out on a 320×560 phone", () => {
  test.use({ viewport: { width: 320, height: 560 } });

  /** Anything in the game frame that scrolls on its own. The frame is as tall as the game, so nothing should. */
  const frameScrollers = (page: Page) =>
    page.frames().find((f) => f !== page.mainFrame())!.evaluate(() => {
      const doc = document.scrollingElement ?? document.documentElement;
      const out = doc.scrollHeight > doc.clientHeight + 1 ? [`document ${doc.scrollHeight}/${doc.clientHeight}`] : [];
      for (const el of document.querySelectorAll<HTMLElement>("body *")) {
        const st = getComputedStyle(el);
        const y = /auto|scroll/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 1;
        const x = /auto|scroll/.test(st.overflowX) && el.scrollWidth > el.clientWidth + 1;
        if (x || y) out.push(`${el.tagName.toLowerCase()}.${el.className}`);
      }
      return out;
    });

  test("only the page scrolls through the intro, a round and the review", async ({ page }) => {
    const { frame: game } = await openGame(page, "Odd One Out");
    await expect(game.getByRole("dialog", { name: "How to play Odd One Out" })).toBeVisible();
    await expect.poll(() => frameScrollers(page)).toEqual([]);
    await game.getByRole("button", { name: "Start" }).tap();
    await settled(page);
    await expect.poll(() => frameScrollers(page)).toEqual([]);
    for (const [i, name] of ["Fennec", "June", "Bergen", "Fe", "Rotorcraft", "Triton"].entries()) {
      await game.getByRole("button", { name, exact: true }).tap();
      await game.getByRole("button", { name: "Lock in" }).tap();
      if (i < 5) await game.getByText("Next round").tap();
    }
    await collapseResults(page);
    await game.getByText("Review all rounds").tap();
    const rounds = game.getByRole("list", { name: "All rounds" }).locator(".review-round");
    await expect(rounds).toHaveCount(6);
    await expect.poll(() => frameScrollers(page)).toEqual([]);
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight > innerHeight)).toBe(true);
    // The whole review is in the frame: scrolling the page reaches its last round.
    await page.evaluate(() => window.scrollTo(0, document.scrollingElement!.scrollHeight));
    await expect(rounds.last()).toBeInViewport();
  });
});

test("Ricochet lights prints in order over four shots, resumes mid-game and reviews Mewtex's route", async ({ page }) => {
  const { frame: game } = await openGame(page, "Ricochet");
  await game.getByRole("button", { name: "Start", exact: true }).tap();
  // Mewtex's route for the queued board as fine-tune presses from straight up:
  // [5° steps, 0.25° steps, power]. It lights 3, 3, 4 and 2 prints.
  const route = [[-7, -16, 92], [31, 8, 99], [25, 13, 100], [9, 7, 98]] as const;
  for (const [i, [coarse, fine, power]] of route.entries()) {
    const launch = game.getByRole("button", { name: "Launch" });
    await expect(launch).toBeEnabled({ timeout: 15000 });
    await game.getByRole("slider").fill(String(power));
    await launch.focus();
    for (let k = 0; k < Math.abs(coarse); k++) await page.keyboard.press(coarse < 0 ? "Shift+ArrowLeft" : "Shift+ArrowRight");
    for (let k = 0; k < Math.abs(fine); k++) await page.keyboard.press(fine < 0 ? "ArrowLeft" : "ArrowRight");
    await launch.tap();
    if (i === 0) {
      await expect(game.locator("main")).toContainText("3 shots left", { timeout: 15000 });
      await reloadAfterSave(page);
      await expect(game.locator("main")).toContainText("3 shots left");
      await expect(game.getByRole("dialog")).toHaveCount(0);
    }
  }
  await expect(results(page)).toBeVisible({ timeout: 15000 });
  const review = game.getByRole("region", { name: "Results review" });
  await expect(review).toContainText("12 hit");
  await expect(review).toContainText("Prints per shot: 3, 3, 4, 2");
  await verifyResult(page, "12/12 paw prints");
  await viewBoard(page);
  expect(await savedShareBody(page)).toMatch(/^🟪{3} · 🟪{3} · 🟪{4} · 🟪{2}\n/u);
  await collapseResults(page);
  const toggle = review.getByRole("button", { name: "Show Mewtex's route" });
  await toggle.tap();
  await expect(review.getByRole("button", { name: "Show my shots" })).toHaveAttribute("aria-pressed", "true");
});

test("Ranked scores the eight planets by equatorial diameter", async ({ page }) => {
  const { frame: game } = await openGame(page, "Ranked");
  await expect(game.getByRole("dialog", { name: "How to play Ranked" })).toBeVisible();
  await game.getByRole("button", { name: "Start" }).click();
  const names = ["Jupiter", "Saturn", "Uranus", "Neptune", "Earth", "Venus", "Mars", "Mercury"];
  const cards = game.locator(".order-card");
  for (const [targetIndex, name] of names.entries()) {
    while (true) {
      const labels = await cards.locator(".order-label").allInnerTexts();
      const currentIndex = labels.indexOf(name);
      if (currentIndex === targetIndex) break;
      await game.getByRole("button", { name: `Move ${name} ${currentIndex > targetIndex ? "up" : "down"}`, exact: true }).tap();
    }
    await expect(cards.nth(targetIndex)).toContainText(name);
  }
  await game.getByRole("button", { name: "Submit order" }).tap();
  // The review sets your ranking beside the answer, with every diameter.
  const review = game.getByRole("table", { name: "Your order beside the real order" });
  await expect(review.locator(".review-pick.hit")).toHaveCount(8);
  await expect(review.locator(".review-truth").first()).toContainText("Jupiter");
  await expect(review.locator(".review-truth").first()).toContainText("142,984 km");
  await expect(results(page)).toContainText("Score 100");
  // The results sheet owns the score and verdict; the review only shows the shelf.
  await expect(game.locator(".play-review")).not.toContainText(/Score \d+|beat Mewtex/);
  await expect(game.locator(".play-review")).not.toContainText(/out of place|pairs?\b/);
  // Reopening a finished puzzle skips the intro and keeps the review.
  await page.reload();
  await expect(review.locator(".review-pick.hit")).toHaveCount(8);
  await expect(game.getByRole("dialog", { name: "How to play Ranked" })).toHaveCount(0);
  await verifyResult(page, "Score 100");
});

test.describe("on a 320×560 phone", () => {
  test.use({ viewport: { width: 320, height: 560 } });

  test("Ranked drags a row by touch past the fold and keeps the order after reload", async ({ page }) => {
    const { frame: game, day } = await openGame(page, "Ranked");
    await game.getByRole("button", { name: "Start" }).tap();
    const cards = game.locator(".order-card");
    await expect(cards).toHaveCount(8);
    const labels = () => cards.locator(".order-label").allInnerTexts();
    const before = await labels();
    const dropped = [...before.slice(1), before[0]];

    // The list is taller than the frame: hold the first row's grip at the bottom
    // edge and the frame scrolls until the row can land last. Measure the grip
    // once the intro has closed and the frame has stopped resizing: a touch that
    // misses it lands on the row, which waits for a hold and drops a quick move.
    await expect(game.getByRole("dialog")).toHaveCount(0);
    const gripBox = () => cards.first().locator(".order-grip").boundingBox();
    let grip = (await gripBox())!;
    await expect
      .poll(async () => {
        const last = grip;
        grip = (await gripBox())!;
        return grip.x === last.x && grip.y === last.y;
      })
      .toBe(true);
    const x = grip.x + grip.width / 2;
    const y = grip.y + grip.height / 2;
    const edge = page.viewportSize()!.height - 6;
    const touch = await finger(page);
    await touch.down(x, y);
    for (let i = 1; i <= 12; i++) await touch.move(x, y + ((edge - y) * i) / 12);
    await expect(cards.first().locator(".rank")).toHaveText("8");
    await expect(cards.first().locator(".rank")).toBeInViewport();
    await touch.up();
    await expect.poll(labels).toEqual(dropped);
    await expect(game.getByRole("status")).toHaveText(`Moved ${before[0]} to #8.`);

    await reloadAfterSave(page, day);
    await expect(cards).toHaveCount(8);
    expect(await labels()).toEqual(dropped);
    await expect(game.getByRole("dialog")).toHaveCount(0);
  });
});

// Catwalk: the hidden walk comes from the published manifest.
async function catwalkBoard(page: Page) {
  const { day } = (await findGame(page.request, "catwalk"))!;
  const published = await manifest(page.request, day.puzzleNumber);
  return boardOf(published.puzzles.find((p) => p.game.id === "catwalk")!.puzzle as Puzzle);
}

type Frame = ReturnType<Page["frameLocator"]>;
const tileOf = (frame: Frame, c: number) => frame.locator(`.tile[data-cell="${c}"]`);

/** Draw a walk with the tap fallback: tap the flap (which resets the walk), then each tile. */
async function tapWalk(frame: Frame, walk: readonly number[]) {
  for (const c of walk) await tileOf(frame, c).tap();
}

/** Wait until today's first puzzle has a saved board with this many walks submitted and this walk drawn since. */
async function walkSaved(page: Page, tries: number, path?: readonly number[]) {
  const id = await page.locator("main[data-puzzle-id]").getAttribute("data-puzzle-id");
  const saved = () =>
    page.evaluate((key) => {
      const state = JSON.parse(localStorage.getItem(key) ?? "{}") as { guesses?: unknown[]; path?: number[] };
      return { tries: state.guesses?.length, path: state.path };
    }, `dg:v3:state:${id}`);
  await expect.poll(saved).toEqual({ tries, path });
}

/** Wrong walks for the board: right length, flap to bowl, every paw print, not the cat's walk. */
function wrongWalks(board: ReturnType<typeof boardOf>, count: number, spread = 1) {
  return routesMatching({ start: board.start, end: board.end, length: board.length }, 4000)
    .filter((r) => board.given.every((g) => r.includes(g)) && r.some((c) => !board.onRoute.has(c)))
    .filter((_, i) => i % spread === 0)
    .slice(0, count);
}
const brokenCount = (walk: number[], board: ReturnType<typeof boardOf>) => {
  const b = brokenClues(walk, board);
  return b.rows.length + b.cols.length;
};

test("Catwalk draws by drag and by tap, marks the clues a walk breaks, keeps them across reloads and reviews the real walk", async ({ page }) => {
  const board = await catwalkBoard(page);
  const wrong = wrongWalks(board, 1)[0]!;
  const broke = brokenCount(wrong, board);
  const { frame, day } = await openGame(page, "Catwalk");
  await expect(frame.getByRole("dialog", { name: "How to play Catwalk" })).toBeVisible({ timeout: 10_000 });
  await frame.getByRole("figure", { name: "Demo" }).waitFor();
  await frame.getByRole("button", { name: "Start" }).tap();
  await settled(page);
  // The edge clues: one number per row and per column.
  await expect(frame.locator(".clue")).toHaveCount(12);

  // Primary gesture: one drag from the flap along the walk.
  const centre = async (c: number) => {
    const b = (await tileOf(frame, c).boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2] as const;
  };
  const [x0, y0] = await centre(wrong[0]!);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (const c of wrong.slice(1)) {
    const [x, y] = await centre(c);
    await page.mouse.move(x, y, { steps: 2 });
  }
  await page.mouse.up();
  await expect(frame.locator(".meter")).toHaveText(`${board.length} of ${board.length} tiles`);

  // Grabbing the walk at a tile cuts it back to there.
  const send = frame.getByRole("button", { name: "Submit walk" });
  await expect(send).toBeEnabled();
  await tileOf(frame, wrong.at(-3)!).tap();
  await expect(frame.locator(".meter")).toHaveText(`${board.length - 2} of ${board.length} tiles`);
  await expect(send).toBeDisabled();
  await tapWalk(frame, wrong.slice(-2));
  await send.tap();
  // The wrong walk stays on the board, with the clues it broke in pink.
  await expect(frame.locator(".kit-message")).toContainText(`That walk broke ${broke} ${broke === 1 ? "clue" : "clues"}, marked in pink.`);
  await expect(frame.locator(".clue.broken")).toHaveCount(broke);
  await expect(frame.locator(".tile.on-path")).toHaveCount(board.length);
  await expect(frame.locator(".counter")).toHaveText("1 try · Purrfect in 1");
  await expect(frame.locator(".try")).toHaveCount(1);

  // Submitting the same walk again is refused and costs nothing.
  await send.tap();
  await expect(frame.locator(".kit-message")).toContainText("already tried that walk");
  await expect(frame.locator(".try")).toHaveCount(1);

  // Reload: no intro, the try and its broken clues are still there.
  await walkSaved(page, 1);
  await reloadAfterSave(page, day);
  await expect(frame.locator(".try")).toHaveCount(1);
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(frame.locator(".clue.broken")).toHaveCount(broke);

  // Fallback: tap out the real walk, tile by tile, starting from the flap.
  await tapWalk(frame, board.route);
  await frame.getByRole("button", { name: "Submit walk" }).tap();
  const label = "2 tries (Purrfect in 1)";
  await expect(results(page)).toContainText(label);
  expect(await savedShareBody(page)).toContain(`${board.length}-tile walk`);

  // The finished puzzle reviews the real walk.
  await page.reload();
  await collapseResults(page);
  await expect(frame.locator(".meter")).toContainText("The cat's real walk");
  await expect(frame.locator(".tile.truth")).toHaveCount(board.length);
  // The results sheet has the score and Mewtex's line; the review doesn't repeat them.
  await expect(frame.locator(".kit-message")).toBeHidden();
  await expect(frame.locator(".counter")).toBeHidden();
  await expect(frame.getByRole("button", { name: "Submit walk" })).toBeHidden();
  await page.reload();
  await verifyResult(page, label);
});

test("Catwalk keeps the walk being drawn, plays on past three wrong walks and still scores the solve", async ({ page }) => {
  const board = await catwalkBoard(page);
  const wrongs = wrongWalks(board, 5, 50);
  expect(wrongs).toHaveLength(5);
  const { frame } = await openGame(page, "Catwalk");
  await frame.getByRole("button", { name: "Start" }).tap();

  // A half-drawn walk is there after a reload, with no intro and no try used.
  const half = wrongs[0]!.slice(0, 6);
  await tapWalk(frame, half);
  await walkSaved(page, 0, half);
  await page.reload();
  await expect(frame.locator(".meter")).toHaveText(`6 of ${board.length} tiles`, { timeout: 10_000 });
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(frame.locator(".counter")).toBeHidden();

  for (const [i, walk] of wrongs.entries()) {
    await tapWalk(frame, walk);
    await frame.getByRole("button", { name: "Submit walk" }).tap();
    await expect(frame.locator(".try")).toHaveCount(i + 1);
  }
  await expect(frame.locator(".counter")).toHaveText("5 tries · Purrfect in 1");
  await expect(results(page)).toHaveCount(0);
  expect(await storedResults(page)).toEqual([]);

  await tapWalk(frame, board.route);
  await frame.getByRole("button", { name: "Submit walk" }).tap();
  const sheet = results(page);
  await expect(sheet).toContainText("6 tries (Purrfect in 1)");
  await expect(sheet).toContainText("Good");
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "won", score: 60, tries: 6 })]);
});

test("Catwalk: Show answer asks first in place, then ends the puzzle as Knocked off with the cat's real walk", async ({ page }) => {
  const board = await catwalkBoard(page);
  const { frame } = await openGame(page, "Catwalk");
  await frame.getByRole("button", { name: "Start" }).tap();
  await tapWalk(frame, wrongWalks(board, 1)[0]!);
  await frame.getByRole("button", { name: "Submit walk" }).tap();
  await expect(frame.locator(".try")).toHaveCount(1);

  await giveUpTwice(page, frame);
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Gave up");
  expect(await storedResults(page)).toEqual([expect.objectContaining({ outcome: "lost", score: 0 })]);

  // Still over after a reload.
  await page.reload();
  await collapseResults(page);
  await expect(frame.locator(".tile.truth")).toHaveCount(board.length);
  await expect(frame.locator(".try")).toHaveCount(1);
  await expect(showAnswer(frame)).toBeHidden();
  await expect(frame.getByRole("button", { name: "Submit walk" })).toBeHidden();
});

test.describe("Littermates", () => {
  type Frame = ReturnType<Page["frameLocator"]>;
  const card = (game: Frame, name: string) => game.getByRole("button", { name: new RegExp(`^${name}, `) });
  async function guess(game: Frame, a: string, b: string) {
    await card(game, a).tap();
    await card(game, b).tap();
    await expect(card(game, b)).toHaveAttribute("aria-pressed", "true");
    await game.getByRole("button", { name: "Submit", exact: true }).tap();
  }
  const pairs = [
    ["Human", "Chimpanzee"],
    ["Spotted hyena", "House cat"],
    ["Hippopotamus", "Humpback whale"],
    ["Red panda", "Raccoon"],
    ["Peregrine falcon", "Scarlet macaw"],
    ["Greater flamingo", "Great crested grebe"],
  ] as const;

  test("misses, a resume and a refused repeat, then all six pairs and the review", async ({ page }) => {
    const { frame: game, day } = await openGame(page, "Littermates");
    await expect(game.getByRole("dialog", { name: "How to play Littermates" })).toBeVisible({ timeout: 10_000 });
    await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
    await game.getByRole("button", { name: "Start" }).tap();

    await guess(game, "Gorilla", "Chimpanzee");
    const log = game.getByRole("list", { name: "Your guesses this round" });
    await expect(log).toContainText("Gorilla + Chimpanzee");
    await expect(log).toContainText("not the pair");
    await expect(log.locator(".mark")).toHaveClass("mark miss");
    await expect(card(game, "Gorilla")).toHaveAttribute("aria-label", /not the pair/);
    await expect(game.getByText(/one is a littermate|neither is a littermate|half right/i)).toHaveCount(0);
    await expect(game.getByText("2 tries left this round")).toBeVisible();
    await expect(game.getByRole("button", { name: /pounce/i })).toHaveCount(0);

    // Reloading mid-round keeps the guess and the tries, and skips the intro.
    await reloadAfterSave(page, day);
    await expect(game.getByRole("dialog")).toHaveCount(0);
    await expect(log).toContainText("Gorilla + Chimpanzee");
    await expect(log).toContainText("not the pair");
    // The same pair again is refused and costs nothing.
    await guess(game, "Gorilla", "Chimpanzee");
    await expect(game.getByText("You already tried that pair.")).toBeVisible();
    await expect(game.getByText("2 tries left this round")).toBeVisible();
    await card(game, "Gorilla").tap();
    await card(game, "Human").tap();
    await game.getByRole("button", { name: "Submit", exact: true }).tap();
    await expect(game.getByText("Correct on try 2: 2 points.")).toBeVisible();
    await expect(game.getByRole("img", { name: /Human and Chimpanzee are closest/ })).toBeVisible();
    await game.getByRole("button", { name: "Next round" }).tap();
    // A new round starts with its own three tries.
    await expect(game.getByText("3 tries left this round · 2 points")).toBeVisible();

    for (const [i, [a, b]] of pairs.slice(1).entries()) {
      await guess(game, a, b);
      if (i < 4) await game.getByRole("button", { name: "Next round" }).tap();
    }
    await verifyResult(page, "17/18 points");
    const share = await savedShareBody(page);
    expect(share).toBe("⬛🟪\n🟪\n🟪\n🟪\n🟪\n🟪\n😺");
    expect(share).not.toContain("Chimpanzee");
    await viewBoard(page);
    await collapseResults(page);
    const review = game.getByRole("region", { name: "Your result" });
    // The results sheet has the tier, the result line and Mewtex: the review doesn't repeat them.
    await expect(review).not.toContainText("/18");
    await expect(game.locator(".kit-message")).toBeHidden();
    const rounds = review.locator(".review-item");
    await expect(rounds).toHaveCount(6);
    await expect(rounds.first()).toContainText("Closest relatives: Human + Chimpanzee");
    await expect(rounds.first()).toContainText("Wrong guesses: Gorilla + Chimpanzee");
    await expect(rounds.first()).toContainText("2 points");
    await expect(rounds.nth(1)).toContainText("3 points");
    await expect(rounds.nth(3)).toContainText("Musteloidea");
    await expect(game.getByText("Open Tree of Life")).toBeVisible();
  });

  test("running out on a round shows the pair and moves on: every round is played, and a low average loses", async ({ page }) => {
    const { frame: game } = await openGame(page, "Littermates");
    await game.getByRole("button", { name: "Start" }).tap();
    const misses = [
      [["Gorilla", "Human"], ["Gorilla", "Orangutan"], ["Gorilla", "Chimpanzee"]],
      [["Spotted hyena", "Gray wolf"], ["Spotted hyena", "Horse"], ["Gray wolf", "Horse"]],
      [["Pig", "Hippopotamus"], ["Pig", "White rhinoceros"], ["Hippopotamus", "White rhinoceros"]],
    ] as const;
    for (const [i, round] of misses.entries()) {
      for (const [j, [a, b]] of round.entries()) {
        await guess(game, a, b);
        if (i === 0 && j === 1) {
          const log = game.getByRole("list", { name: "Your guesses this round" });
          await expect(log.locator(".mark")).toHaveClass(["mark miss", "mark miss"]);
          await expect(log.locator(".log-note")).toHaveText(["not the pair", "not the pair"]);
          await expect(game.getByText("1 try left this round")).toBeVisible();
        }
      }
      await expect(game.getByText(`Out of tries. The pair was ${pairs[i]![0]} + ${pairs[i]![1]}.`)).toBeVisible();
      await game.getByRole("button", { name: "Next round" }).tap();
      await expect(game.getByText("3 tries left this round · 0 points")).toBeVisible();
    }
    // The last three rounds are still played, each on the first try: 9 of 18 points, a score of 50.
    for (const [i, [a, b]] of pairs.slice(3).entries()) {
      await guess(game, a, b);
      if (i < 2) await game.getByRole("button", { name: "Next round" }).tap();
    }
    await expect(results(page)).toContainText("9/18 points", { timeout: 5000 });
    await expect(results(page)).toContainText("Knocked off");
    await collapseResults(page);
    await game.getByRole("button", { name: "Review all rounds" }).tap();
    const rounds = game.getByRole("region", { name: "Your result" }).locator(".review-item");
    await expect(rounds).toHaveCount(6);
    await expect(rounds.nth(2)).toContainText("0 points");
    await expect(rounds.nth(2)).toContainText("Closest relatives: Hippopotamus + Humpback whale");
    await expect(rounds.nth(5)).toContainText("3 points");
    await expect(rounds.nth(5)).toContainText("Closest relatives: Greater flamingo + Great crested grebe");
  });
});

