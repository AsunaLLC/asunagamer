import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { settled, stagingStrip } from "./layout";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

// The smallest supported phone, so overflow and touch-target problems show up here first.
test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

async function openToday(page: Page) {
  await page.clock.setFixedTime(FROZEN_NOW);
  await serveAsToday(page, page.request, "tabby-of-contents");
  await page.goto("/");
  await page.locator("section.today").getByRole("link", { name: "Play", exact: true }).tap();
  const game = page.frameLocator('iframe[title="Daily puzzle"]');
  await expect(game.getByRole("dialog", { name: "How to play Tabby of Contents" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await game.getByRole("button", { name: "Start" }).tap();
  // The host scrolls and refits the frame as the intro closes: measure only once it holds still.
  await settled(page);
  return game;
}

const card = (game: FrameLocator, n: number) => game.locator(`[data-place-target="card-${n}"]`);
const tagFor = (game: FrameLocator, title: string) => game.locator("[data-place-item]").filter({ hasText: title }).first();

/**
 * The primary gesture: drag a title tag onto a card (or "tray") with the pointer. The host page scrolls,
 * so a target off-screen is reached as a player would: hold the pointer near the top or bottom of the
 * game's visible area (under the host's sticky bar) and let the drag edge-scroll the page.
 */
async function drag(page: Page, game: FrameLocator, title: string, to: number | "tray") {
  const tag = tagFor(game, title);
  await tag.scrollIntoViewIfNeeded();
  await settled(page);
  const from = (await tag.boundingBox())!;
  const target = to === "tray" ? game.locator(".dock") : card(game, to);
  const screen = page.viewportSize()!.height;
  const visibleTop = await page.locator(".topbar").evaluate((el) => el.getBoundingClientRect().bottom);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 12, { steps: 3 });
  for (let i = 0; i < 150; i++) {
    const box = (await target.boundingBox())!;
    const y = to === "tray" ? box.y + 12 : box.y + 28; // a card's header, or the tray's top strip
    // Drop only once the target sits clear of the edge-scroll zones, so the page has stopped moving.
    if (y > visibleTop + 70 && y < screen - 70) {
      await page.mouse.move(box.x + box.width / 2, y, { steps: 8 });
      // Out of the edge zones the page stops; once it holds still, aim at where the target ended up.
      await settled(page);
      const still = (await target.boundingBox())!;
      await page.mouse.move(still.x + still.width / 2, to === "tray" ? still.y + 12 : still.y + 28, { steps: 2 });
      break;
    }
    await page.mouse.move(160, y <= visibleTop + 70 ? visibleTop + 10 : screen - 10, { steps: 2 });
    await page.waitForTimeout(40);
  }
  await page.mouse.up();
}

/** The fallback: tap a title, then a card's slot (or the title already there, to swap). */
async function tapPlace(game: FrameLocator, title: string, to: number) {
  await tagFor(game, title).tap();
  const slot = card(game, to).locator(".slot, [data-place-item]").first();
  await slot.tap();
}

const noOverflow = (game: FrameLocator) => game.locator("html").evaluate((el) => el.scrollWidth - el.clientWidth);

/** What scrolls inside the game: its own document, or any box. Empty when only the host page scrolls. */
const innerScrollers = (game: FrameLocator) =>
  game.locator("html").evaluate(() => {
    const out: string[] = [];
    const doc = document.scrollingElement ?? document.documentElement;
    if (doc.scrollHeight > doc.clientHeight + 1) out.push(`document ${doc.scrollHeight}/${doc.clientHeight}`);
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const style = getComputedStyle(el);
      const y = /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
      const x = /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
      if (x || y) out.push(`${el.tagName.toLowerCase()}.${el.className}`);
    }
    return out;
  });

/** The host page is what scrolls: it is taller than the screen. */
const pageScrolls = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollHeight > window.innerHeight);

/** A real one-finger touchscreen (Playwright only taps), so touch-action applies. */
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

test("Tabby of Contents: drag titles onto contents, resume, check once and review", async ({ page }) => {
  // Long on purpose: edge-scrolled drags, a mid-game reload and a finished reload. Room for a busy machine.
  test.setTimeout(60_000);
  const game = await openToday(page);
  expect(await noOverflow(game)).toBe(0);
  // One scrolling page: the frame is as tall as the game, so only the host page scrolls.
  await expect.poll(() => innerScrollers(game)).toEqual([]);
  expect(await pageScrolls(page)).toBe(true);
  const triesLeft = game.locator(".tries-left");

  // The first screen of the smallest phone shows every title and Check, right above the cards.
  const visibleTop = await page.locator(".topbar").evaluate((el) => el.getBoundingClientRect().bottom);
  const screen = page.viewportSize()!.height;
  const onFirstScreen = async (box: { y: number; height: number } | null) => {
    expect(box!.y).toBeGreaterThanOrEqual(visibleTop);
    expect(box!.y + box!.height).toBeLessThanOrEqual(screen);
  };
  for (let i = 0; i < 6; i++) await onFirstScreen(await game.locator(".rack [data-place-item]").nth(i).boundingBox());
  await onFirstScreen(await game.getByRole("button", { name: /^(Check how many cards are right|Lock in your last check)/ }).boundingBox());
  await onFirstScreen(await card(game, 0).locator(".card-head").boundingBox());
  const trayHeight = (await game.locator(".dock").boundingBox())!.height;

  await drag(page, game, "Emu War", 1);
  await expect(card(game, 1).locator(".card-head")).toContainText("Emu War");
  await expect(triesLeft).toHaveText("1 try left"); // moving titles is free
  // A placed title leaves an empty spot: the tray keeps its height, so the cards below never move.
  await expect(game.locator(".rack .socket")).toHaveCount(1);
  expect((await game.locator(".dock").boundingBox())!.height).toBeCloseTo(trayHeight, 0);

  // A real finger drags a title from the tray down to card E, below the screen: holding it near the
  // bottom edge scrolls the page until the card shows.
  await page.evaluate(() => window.scrollTo(0, 0));
  await settled(page);
  const l0 = (await tagFor(game, "Larry (cat)").boundingBox())!;
  const touch = await finger(page);
  await touch.down(l0.x + l0.width / 2, l0.y + l0.height / 2);
  await touch.move(l0.x + l0.width / 2, l0.y + l0.height / 2 + 12);
  // The dragged copy keeps the tray's compact look: its text fits inside it.
  const ghost = game.locator(".kit-place-ghost");
  await expect(ghost).toHaveCount(1);
  expect(await ghost.evaluate((g) => g.scrollHeight - g.clientHeight)).toBeLessThanOrEqual(1);
  const head = card(game, 4).locator(".card-head");
  for (let i = 0; i < 150; i++) {
    const e = (await head.boundingBox())!;
    if (e.y > visibleTop + 70 && e.y + e.height < screen - 70) {
      await touch.move(e.x + e.width / 2, e.y + e.height / 2);
      await settled(page);
      const still = (await head.boundingBox())!;
      await touch.move(still.x + still.width / 2, still.y + still.height / 2);
      break;
    }
    await touch.move(160, screen - 10);
    await page.waitForTimeout(40);
  }
  await touch.up();
  await expect(card(game, 4).locator(".card-head")).toContainText("Larry (cat)");

  // Keyboard: Enter picks a title up, Enter on a slot puts it there.
  await game.getByRole("button", { name: "Anglo-Zanzibar War, not placed yet" }).focus();
  await page.keyboard.press("Enter");
  await expect(game.getByRole("button", { name: "Anglo-Zanzibar War, not placed yet" })).toHaveAttribute("aria-pressed", "true");
  await game.getByRole("button", { name: "Drop a title here, card D" }).focus();
  await page.keyboard.press("Enter");
  await expect(card(game, 3).locator(".card-head")).toContainText("Anglo-Zanzibar War");

  // A reload mid-game skips the intro and keeps the placed titles (once the host has stored them).
  const saved = () => page.evaluate(() => localStorage.getItem("dg:v3:state:tabby-of-contents") ?? "");
  await expect.poll(saved).toContain("[null,1,null,3,4,null]");
  await page.reload();
  await expect(card(game, 3).locator(".card-head")).toContainText("Anglo-Zanzibar War");
  await settled(page);
  await expect(game.getByRole("dialog")).toHaveCount(0);

  const checkButton = game.getByRole("button", { name: /^(Check how many cards are right|Lock in your last check)/ });
  await expect(checkButton).toBeDisabled();
  await tapPlace(game, "Stubbs (cat)", 0);
  await tapPlace(game, "Dancing plague of 1518", 5);
  await tapPlace(game, "Tanganyika laughter epidemic", 2);

  // Dragging is free in every direction: back to the titles list, then onto a full card, which sends its title back.
  await drag(page, game, "Tanganyika laughter epidemic", "tray");
  await expect(game.getByRole("button", { name: "Tanganyika laughter epidemic, not placed yet" })).toBeVisible();
  await drag(page, game, "Tanganyika laughter epidemic", 5);
  await expect(game.getByRole("button", { name: "Dancing plague of 1518, not placed yet" })).toBeVisible();
  await drag(page, game, "Dancing plague of 1518", 2);
  // The two outbreaks are now the wrong way round: two slips, still a pass.
  await expect(card(game, 5).locator(".card-head")).toContainText("Tanganyika laughter epidemic");

  // One check: the first tap arms, the second locks it in.
  await checkButton.tap();
  await expect(game.getByText("You only get one check")).toBeVisible();
  await checkButton.tap();

  const label = "4/6 cards";
  const sheet = results(page);
  await expect(sheet).toContainText(label);
  await expect(sheet).toContainText("Good");
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await sharedBody(page)).toBe("🟪🟪🟪🟪⬛⬛");

  // Reopening the finished puzzle shows every contents list with its true article and its source.
  await page.reload();
  await expect(sheet).toContainText(label);
  // The restored game re-sends its result as its review renders, which reopens the sheet: collapse it after.
  await expect(game.locator(".card.matched")).toHaveCount(4);
  await settled(page);
  await collapseResults(page);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.locator(".card.matched")).toHaveCount(4);
  await expect(game.locator(".card.missed")).toHaveCount(2);
  await expect(game.locator(".dock")).toBeHidden();
  await expect(card(game, 0)).toContainText("Right from your first check");
  await expect(card(game, 2)).toContainText("Your last pick was Dancing plague of 1518");
  await expect(card(game, 2)).toContainText("1962 outbreak of mass hysteria");
  await expect(card(game, 5)).toContainText("Veracity of deaths");
  await expect(card(game, 1)).toContainText("revision 1386571001 of 19 Nov 2026");
  await expect(game.getByText(/available under CC BY-SA 4\.0/)).toBeVisible();
  expect(await noOverflow(game)).toBe(0);
  // The long review grows the frame too: still only the page scrolls, and it reaches the credits.
  await expect.poll(() => innerScrollers(game)).toEqual([]);
  expect(await pageScrolls(page)).toBe(true);
  const credits = game.getByText(/available under CC BY-SA 4\.0/);
  await settled(page);
  await page.evaluate(() => window.scrollTo(0, document.scrollingElement!.scrollHeight));
  await settled(page);
  await expect(credits).toBeInViewport();
});

test("Tabby of Contents is knocked off when the one check has under four right, and reveals the answers", async ({ page }) => {
  const game = await openToday(page);
  // Alphabetical titles on A to F: none of them right.
  const titles = ["Anglo-Zanzibar War", "Dancing plague of 1518", "Emu War", "Larry (cat)", "Stubbs (cat)", "Tanganyika laughter epidemic"];
  for (const [i, t] of titles.entries()) await tapPlace(game, t, i);
  const checkButton = game.getByRole("button", { name: /^(Check how many cards are right|Lock in your last check)/ });
  await checkButton.tap();
  await checkButton.tap();
  const sheet = results(page);
  await expect(sheet).toContainText("0/6 cards");
  await expect(sheet).toContainText("Knocked off");
  expect(await sharedBody(page)).toBe(`${"⬛".repeat(6)} 😿`);
  await collapseResults(page);
  await expect(game.locator(".card.missed")).toHaveCount(6);
  await expect(card(game, 0)).toContainText("Stubbs (cat)");
  await expect(card(game, 0)).toContainText("Your last pick was");
});

/** Layout shifts inside the game frame. Chrome doesn't exempt them for taps inside the frame, so every one counts. */
async function recordShifts(page: Page) {
  await page.addInitScript(() => {
    if (window.top === window) return;
    const w = window as unknown as { __shifts: number[] };
    w.__shifts = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & { value: number })[]) w.__shifts.push(e.value);
    }).observe({ type: "layout-shift", buffered: true });
  });
}

/** The layout shift inside the game since the last call. */
const shiftSince = (game: FrameLocator) =>
  game.locator("html").evaluate(() => {
    const w = window as unknown as { __shifts: number[] };
    const total = w.__shifts.reduce((a, b) => a + b, 0);
    w.__shifts = [];
    return total;
  });

test("Tabby of Contents holds still while titles are placed, checked and revealed", async ({ page }) => {
  await recordShifts(page);
  const game = await openToday(page);
  await shiftSince(game);
  // Notes of every length, titles of every height and the armed Check move nothing on the board.
  const titles = ["Stubbs (cat)", "Emu War", "Tanganyika laughter epidemic", "Anglo-Zanzibar War", "Larry (cat)", "Dancing plague of 1518"];
  for (const [i, t] of titles.entries()) await tapPlace(game, t, i);
  await tagFor(game, "Larry (cat)").tap(); // picked up: a short note
  await tagFor(game, "Larry (cat)").tap(); // and put down again
  await tapPlace(game, "Larry (cat)", 2); // swapped with card C's three-line title
  const checkButton = game.getByRole("button", { name: /^(Check how many cards are right|Lock in your last check)/ });
  await checkButton.tap();
  await expect(checkButton).toHaveText("Lock in");
  await settled(page);
  expect(await shiftSince(game)).toBeLessThan(0.01);
  // The review replaces the board instead of sliding it up where the titles were.
  await checkButton.tap();
  await expect(results(page)).toBeVisible();
  await expect(game.locator(".card.matched, .card.missed")).toHaveCount(6);
  await settled(page);
  expect(await shiftSince(game)).toBeLessThan(0.01);
});

test("Tabby of Contents keeps the note and the titles in reach on a small phone", async ({ page }) => {
  const game = await openToday(page);
  const visibleTop = await page.locator(".topbar").evaluate((el) => el.getBoundingClientRect().bottom);
  const screen = page.viewportSize()!.height;
  const shown = async (box: { y: number; height: number } | null) => box!.y >= visibleTop && box!.y + box!.height <= screen;
  const scrollY = () => page.evaluate(() => window.scrollY);
  // Picking a title up and putting it down never scrolls the page.
  await page.evaluate(() => window.scrollTo(0, 30));
  await settled(page);
  const y = await scrollY();
  await tagFor(game, "Emu War").tap();
  await tagFor(game, "Emu War").tap();
  await settled(page);
  expect(await scrollY()).toBe(y);
  // Tapping an empty card at the bottom with nothing picked up says how to fill it, and shows the titles.
  const slot = card(game, 5).locator(".slot");
  const f = (await slot.boundingBox())!;
  await page.evaluate((by) => window.scrollBy(0, by), f.y - screen / 2);
  await settled(page);
  // The player has stopped scrolling (the host ignores a game's scroll while the page still moves).
  await page.waitForTimeout(300);
  const note = game.locator(".top-message");
  expect(await shown(await note.boundingBox())).toBe(false);
  await slot.tap();
  await expect(note).toHaveText("Pick a title first, then tap the card.");
  await settled(page);
  expect(await shown(await note.boundingBox())).toBe(true);
  expect(await shown(await tagFor(game, "Emu War").boundingBox())).toBe(true);
});

test.describe("on a 390×844 phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Tabby of Contents shows all titles, Check and all six cards at once", async ({ page }) => {
    const game = await openToday(page);
    const visibleTop = await page.locator(".topbar").evaluate((el) => el.getBoundingClientRect().bottom);
    const strip = await stagingStrip(page);
    const inView = async (box: { y: number; height: number } | null) => {
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(visibleTop);
      expect(box!.y + box!.height).toBeLessThanOrEqual(844 + strip);
    };
    for (let i = 0; i < 6; i++) await inView(await card(game, i).boundingBox());
    const titles = game.locator(".rack [data-place-item]");
    await expect(titles).toHaveCount(6);
    for (let i = 0; i < 6; i++) await inView(await titles.nth(i).boundingBox());
    await inView(await game.getByRole("button", { name: /^(Check how many cards are right|Lock in your last check)/ }).boundingBox());
    // The tray of titles sits above the cards, never over them, and nothing scrolls sideways or inside a box.
    const tray = (await game.locator(".dock").boundingBox())!;
    for (let i = 0; i < 6; i++) expect((await card(game, i).boundingBox())!.y).toBeGreaterThanOrEqual(tray.y + tray.height - 1);
    expect(await noOverflow(game)).toBe(0);
    await expect.poll(() => innerScrollers(game)).toEqual([]);
  });
});
