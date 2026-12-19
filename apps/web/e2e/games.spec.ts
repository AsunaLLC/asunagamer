import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { boardOf, type Puzzle } from "../../../games/catwalk/src/logic";
import { routesMatching } from "../../../games/catwalk/src/solver";
import { sharedBody } from "./share";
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
  await frame.getByText("Lock in order").tap();
  // The starting shuffle comes from the puzzle's content, so read the score back.
  await expect(results(page)).toContainText(/Score \d+/);
  const label = (await results(page).textContent())!.match(/Score \d+/)![0];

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
  expect(share).toMatch(/^\S+ [🟪🟧⬛]{8} 🐾$/u);
  expect(share).not.toContain(secondLabel);
});

test("Price Check opens on its intro, restores a partial receipt and wins without exact prices", async ({ page }) => {
  const { frame, day, slot } = await openGame(page, "Price Check");
  // The basket comes from the day's payload.
  const { items } = slot.puzzle as { items: { cents: number }[] };
  await frame.getByRole("button", { name: "Start" }).tap();
  await expect(frame.getByRole("img", { name: "5 items left to price" })).toBeVisible();
  // Four exact prices and one at double the price (0%) still clear the 65% bar.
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
    // Every round is played: Mewtex reacts, but never counts down lives.
    if (i < 5) {
      await expect(page.locator(".watcher-bubble")).toHaveClass(/\bvisible\b/);
      await expect(page.locator(".watcher-bubble")).not.toContainText(/life|lives|running low/i);
    }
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

test("Reel Prowl opens on its intro, recovers from a wrong turn with undo and reviews the shortest trail", async ({ page }) => {
  const { frame: game, day } = await openGame(page, "Reel Prowl");
  await expect(game.getByRole("dialog", { name: "How to play Reel Prowl" })).toBeVisible();
  await game.getByRole("button", { name: "Start" }).tap();
  await expect(game.getByRole("status")).toHaveText("Barbie is 4 links away.");
  await game.getByText("Catch Me If You Can").tap();
  await expect(game.getByRole("status")).toContainText("Not closer: Barbie is 5 links away.");
  await reloadAfterSave(page, day);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.getByText("4 picks left")).toBeVisible();
  await game.getByRole("button", { name: "Undo last pick" }).tap();
  await expect(game.getByRole("status")).toHaveText("Undone. Barbie is 4 links away.");
  await expect(game.getByText("4 picks left")).toBeVisible();
  await game.getByText("Galaxy Quest").tap();
  await expect(game.getByRole("status")).toHaveText("Closer! Barbie is 3 links away.");
  await game.getByText("Love Actually").tap();
  await game.getByText("About Time").tap();
  await game.getByRole("button", { name: /Barbie/ }).tap();
  await expect(game.getByText("1 extra pick over the shortest trail", { exact: false })).toBeVisible();
  await expect(game.getByText("Undone: Catch Me If You Can")).toBeVisible();
  await verifyResult(page, "5 picks · par 4");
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
  await game.getByText("Lock in order").tap();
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

test("Purrecedence drags to reorder, falls back to keys and arrows, and reviews the real order", async ({ page }) => {
  const { frame, day } = await openGame(page, "Purrecedence");
  await expect(frame.getByRole("dialog", { name: "How to play Purrecedence" })).toBeVisible({ timeout: 10_000 });
  await frame.getByRole("button", { name: "Start" }).tap();
  // The same shared drag-to-reorder rows as Ranked and Time Warp.
  const slots = frame.locator(".order-list > li");
  const labels = frame.locator(".order-list .order-label");
  await expect(labels).toHaveText(["Golden Gate Bridge", "Statue of Liberty", "Sydney Opera House", "Brooklyn Bridge", "Empire State Building", "Eiffel Tower"]);

  // Drag Brooklyn Bridge to the top: the rows above slide down while it is held.
  // The host scrolls and refits the frame as the intro closes, so measure once it holds still.
  await settled(page);
  const from = (await slots.nth(3).boundingBox())!;
  const to = (await slots.nth(0).boundingBox())!;
  await page.mouse.move(from.x + from.width * 0.3, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width * 0.3, to.y + to.height * 0.3, { steps: 10 });
  await expect(slots.nth(0)).not.toHaveCSS("transform", "none");
  // The lifted row keeps its paper colour: it never looks like a mark.
  await expect(slots.nth(3).locator(".order-card")).toHaveCSS("background-color", "rgb(255, 250, 240)");
  await page.mouse.up();
  await expect(labels.first()).toHaveText("Brooklyn Bridge");
  // Moving rows is free; only submitting costs a life.
  await expect(frame.getByRole("img", { name: "3 lives left" })).toBeVisible();
  await frame.getByRole("button", { name: "Submit order" }).tap();
  await expect(frame.locator(".kit-message")).toHaveText("1 of 6 in the right place. 2 lives left.");
  await expect(slots.first().locator(".order-card")).toHaveClass(/\bhit\b/);
  await reloadAfterSave(page, day);
  await expect(labels.first()).toHaveText("Brooklyn Bridge");
  await expect(frame.getByRole("dialog")).toHaveCount(0);

  // Without dragging: End on a focused card, then the arrow buttons.
  await frame.getByRole("group", { name: /^2 of 6: Golden Gate Bridge/ }).focus();
  await page.keyboard.press("End");
  await expect(labels.last()).toHaveText("Golden Gate Bridge");
  await expect(frame.getByRole("group", { name: /^6 of 6: Golden Gate Bridge/ })).toBeFocused();
  for (let i = 0; i < 2; i++) await frame.getByRole("button", { name: "Move Eiffel Tower up" }).tap();
  for (let i = 0; i < 2; i++) await frame.getByRole("button", { name: "Move Sydney Opera House down" }).tap();
  await expect(labels).toHaveText(["Brooklyn Bridge", "Statue of Liberty", "Eiffel Tower", "Empire State Building", "Golden Gate Bridge", "Sydney Opera House"]);
  await frame.getByRole("button", { name: "Submit order" }).tap();
  const label = "Solved in 2/3";
  await expect(results(page)).toContainText(label);

  // Reopening the finished puzzle keeps the review: the real order, every year, and where you had each.
  await page.reload();
  await expect(results(page)).toContainText(label);
  await collapseResults(page);
  await expect(frame.getByRole("list", { name: "The real order" })).toBeVisible();
  // The results sheet has the verdict and Mewtex's reaction; the game only shows the review.
  await expect(frame.locator(".kit-message")).toBeHidden();
  const real = frame.locator(".cards > li");
  await expect(real.first()).toContainText("Brooklyn Bridge");
  await expect(real.first()).toContainText("1883");
  await expect(real.last()).toContainText("1973");
  await expect(frame.locator(".card-yours")).toHaveCount(6);
  await expect(frame.getByRole("button", { name: "Submit order" })).toBeHidden();
  await page.reload();
  await verifyResult(page, label);
});

test("Deep Scratch matches typed names, charges only for real answers, resumes and reviews deep cuts", async ({ page }) => {
  const { frame: game, day } = await openGame(page, "Deep Scratch");
  await expect(game.getByRole("dialog", { name: "How to play Deep Scratch" })).toBeVisible();
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await game.getByRole("button", { name: "Start" }).tap();

  const input = game.getByRole("textbox", { name: "Your answer" });
  const feedback = game.locator(".feedback");
  const triesLeft = game.locator(".running");
  const pounce = async (text: string) => {
    await input.fill(text);
    await input.press("Enter");
  };

  await pounce("england");
  await expect(feedback).toContainText("Counted as United Kingdom: 6.8M reads, +2 points.");
  await expect(game.getByRole("list", { name: "Your answers" })).toContainText("United Kingdom");
  await pounce("Hong Kong");
  await expect(feedback).toContainText("No try used");
  await pounce("Narnia");
  await expect(feedback).toContainText("doesn't recognize");
  await expect(triesLeft).toContainText("7 tries left");
  await pounce("Canada");
  await expect(feedback).toContainText("Wrong: Canada drives on the right. That used a try.");
  await expect(triesLeft).toContainText("6 tries left");

  // Mid-game reload: no intro, answers and tries kept. Wait until both pounces are saved.
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("dg:v3:state:deep-scratch") ?? "{}").pounces?.length))
    .toBe(2);
  await reloadAfterSave(page, day);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.getByRole("list", { name: "Your answers" })).toContainText("United Kingdom");
  await expect(game.getByRole("list", { name: "Wrong answers" })).toContainText("Canada");
  await expect(triesLeft).toContainText("6 tries left");
  // Verdict marks: a paw on each found answer, a red X on each wrong one.
  await expect(game.getByRole("list", { name: "Your answers" }).locator(".kit-mark.right")).toHaveCount(1);
  await expect(game.getByRole("list", { name: "Wrong answers" }).locator(".kit-mark.wrong")).toHaveCount(1);

  await pounce("Tuvalu");
  await expect(feedback).toContainText("Deep cut!");
  await pounce("st vincent");
  await pounce("Antigua");
  await input.fill("Solomon Islands");
  await game.getByRole("button", { name: "Submit" }).tap();

  const label = "82/100 points";
  await expect(results(page)).toContainText(label);
  await expect(results(page)).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await savedShareBody(page)).toContain("4 deep cuts, 1 paw wasted");

  // Reopening the finished puzzle keeps the review: score, answers with reads, missed deep cuts.
  await page.reload();
  await expect(results(page)).toContainText(label);
  await collapseResults(page);
  await expect(game.locator(".review-tally")).toHaveText("5 of 5 found · 4 deep cuts · 6 tries used");
  // The results sheet carries the score and Mewtex's verdict; the review doesn't repeat them.
  await expect(game.locator(".feedback")).toBeHidden();
  await expect(game.locator("#app")).not.toContainText(label, { useInnerText: true });
  await expect(game.getByRole("list", { name: "Your answers" })).toContainText("736K reads");
  const missed = game.getByRole("region", { name: "Deep cuts you missed" });
  await expect(missed.locator(".answer-line").first()).toContainText("Malawi");
  await expect(input).toBeHidden();
  await page.reload();
  await verifyResult(page, label);
});

test("Deep Scratch knocks you off after eight wrong answers and still shows the deep cuts", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 560 });
  const { frame: game } = await openGame(page, "Deep Scratch");
  await game.getByRole("button", { name: "Start" }).tap();
  const input = game.getByRole("textbox", { name: "Your answer" });
  for (const country of ["France", "Canada", "Belize", "Ghana", "Nigeria", "Vanuatu", "Rwanda", "Philippines"]) {
    await input.fill(country);
    await input.press("Enter");
  }
  const sheet = results(page);
  await expect(sheet).toContainText("0/100 points");
  await expect(sheet).toContainText("Knocked off");
  await collapseResults(page);
  await expect(game.getByRole("region", { name: "Deep cuts you missed" }).locator(".answer-line").first()).toContainText(
    "Saint Vincent and the Grenadines",
  );
  // At 320x560 the review is taller than the screen: the frame grows to fit it and the host page
  // scrolls, with nothing scrolling inside the game.
  await game.getByText("All 54 answers, least-read first").tap();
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

test("Catwalk draws by drag and by tap, keeps its clues across reloads and reviews the real walk", async ({ page }) => {
  const board = await catwalkBoard(page);
  const wrong = routesMatching(board, 400).find((r) => r.some((c) => !board.onRoute.has(c)))!;
  const lit = wrong.filter((c) => board.onRoute.has(c)).length;
  const { frame, day } = await openGame(page, "Catwalk");
  await expect(frame.getByRole("dialog", { name: "How to play Catwalk" })).toBeVisible({ timeout: 10_000 });
  await frame.getByRole("figure", { name: "Demo" }).waitFor();
  await frame.getByRole("button", { name: "Start" }).tap();
  await settled(page);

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
  // The scored walk clears: its tiles stay lit and dark, it moves to the try list and the next walk starts at the flap.
  await expect(frame.locator(".kit-message")).toContainText(`Try 1: ${lit} of ${board.length} tiles lit. Draw try 2 from the cat flap.`);
  await expect(frame.locator(".meter")).toHaveText(`1 of ${board.length} tiles`);
  await expect(frame.locator(".tile.on-path")).toHaveCount(1);
  await expect(frame.locator(".garden")).toHaveClass(/start-here/);
  await expect(frame.locator(".tries-left")).toHaveText("3 tries left");
  await expect(frame.locator(".try")).toHaveCount(1);
  await expect(frame.locator(".tile.lit")).toHaveCount(lit - 2); // flap and bowl keep their own look
  await expect(frame.locator(".tile.dark")).toHaveCount(board.length - lit);

  // Drawing the same walk again is refused and costs nothing.
  await tapWalk(frame, wrong);
  await send.tap();
  await expect(frame.locator(".kit-message")).toContainText("already tried that walk");
  await expect(frame.locator(".try")).toHaveCount(1);

  // Reload: no intro, the clues are still there and the walk starts fresh.
  await reloadAfterSave(page, day);
  await expect(frame.locator(".try")).toHaveCount(1);
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(frame.locator(".tile.dark")).toHaveCount(board.length - lit);
  await expect(frame.locator(".meter")).toHaveText(`1 of ${board.length} tiles`);

  // Fallback: tap out the real walk, tile by tile.
  await tapWalk(frame, board.route);
  await frame.getByRole("button", { name: "Submit walk" }).tap();
  const label = "Solved in 2/4";
  await expect(results(page)).toContainText(label);
  expect(await savedShareBody(page)).toContain(`${board.length}/${board.length}`);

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

test("Catwalk is lost after four wrong walks and shows the real one", async ({ page }) => {
  const board = await catwalkBoard(page);
  const wrongs = routesMatching(board, 2000)
    .filter((r) => r.some((c) => !board.onRoute.has(c)))
    .filter((_, i) => i % 300 === 0)
    .slice(0, 4);
  expect(wrongs).toHaveLength(4);
  const { frame } = await openGame(page, "Catwalk");
  await frame.getByRole("button", { name: "Start" }).tap();
  for (const walk of wrongs) {
    await tapWalk(frame, walk);
    await frame.getByRole("button", { name: "Submit walk" }).tap();
  }
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Out of tries");
  await collapseResults(page);
  await expect(frame.locator(".tile.truth")).toHaveCount(board.length);
  await expect(frame.locator(".try")).toHaveCount(4);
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

