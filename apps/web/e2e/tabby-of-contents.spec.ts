import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { settled } from "./layout";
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

test("Tabby of Contents: drag titles onto contents, check for a count, resume and review", async ({ page }) => {
  // Long on purpose: edge-scrolled drags, a mid-game reload and a finished reload. Room for a busy machine.
  test.setTimeout(60_000);
  const game = await openToday(page);
  expect(await noOverflow(game)).toBe(0);
  // One scrolling page: the frame is as tall as the game, so only the host page scrolls.
  await expect.poll(() => innerScrollers(game)).toEqual([]);
  expect(await pageScrolls(page)).toBe(true);
  const triesLeft = game.locator(".tries-left");

  await drag(page, game, "Emu War", 1);
  await expect(card(game, 1).locator(".card-head")).toContainText("Emu War");
  await expect(triesLeft).toHaveText("4 tries left"); // moving titles is free

  // A real finger drags a title up from the tray to card E, just above it: scroll the page so both show.
  const visibleTop = await page.locator(".topbar").evaluate((el) => el.getBoundingClientRect().bottom);
  const e0 = (await card(game, 4).boundingBox())!;
  await page.evaluate((by) => window.scrollBy(0, by), e0.y - visibleTop - 8);
  await settled(page);
  const larry = tagFor(game, "Larry (cat)");
  const l0 = (await larry.boundingBox())!;
  const e = (await card(game, 4).boundingBox())!;
  expect(e.y).toBeGreaterThanOrEqual(visibleTop);
  expect(l0.y + l0.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  const touch = await finger(page);
  await touch.down(l0.x + l0.width / 2, l0.y + l0.height / 2);
  for (let i = 1; i <= 8; i++) await touch.move(l0.x + l0.width / 2 + ((e.x + e.width / 2 - l0.x - l0.width / 2) * i) / 8, l0.y + l0.height / 2 + ((e.y + 20 - l0.y - l0.height / 2) * i) / 8);
  await touch.up();
  await expect(card(game, 4).locator(".card-head")).toContainText("Larry (cat)");

  // Keyboard: Enter picks a title up, Enter on a slot puts it there.
  await game.getByRole("button", { name: "Anglo-Zanzibar War, not placed yet" }).focus();
  await page.keyboard.press("Enter");
  await expect(game.getByRole("button", { name: "Anglo-Zanzibar War, not placed yet" })).toHaveAttribute("aria-pressed", "true");
  await game.getByRole("button", { name: "Card D: no title yet" }).focus();
  await page.keyboard.press("Enter");
  await expect(card(game, 3).locator(".card-head")).toContainText("Anglo-Zanzibar War");

  // A reload mid-game skips the intro and keeps the placed titles (once the host has stored them).
  const saved = () => page.evaluate(() => localStorage.getItem("dg:v3:state:tabby-of-contents") ?? "");
  await expect.poll(saved).toContain("[null,1,null,3,4,null]");
  await page.reload();
  await expect(card(game, 3).locator(".card-head")).toContainText("Anglo-Zanzibar War");
  await settled(page);
  await expect(game.getByRole("dialog")).toHaveCount(0);

  const checkButton = game.getByRole("button", { name: /^Check how many cards are right/ });
  await expect(checkButton).toBeDisabled();
  await tapPlace(game, "Stubbs (cat)", 0);
  await tapPlace(game, "Dancing plague of 1518", 2); // the two outbreaks, the wrong way round
  await tapPlace(game, "Tanganyika laughter epidemic", 5);
  await checkButton.tap();
  await expect(game.getByText("4 of 6 right.")).toBeVisible();
  await expect(triesLeft).toHaveText("3 tries left");
  await expect(game.getByText("Already checked", { exact: true })).toBeVisible();
  await expect(checkButton).toBeDisabled(); // the same titles again are refused, not charged
  await expect(game.getByRole("listitem", { name: "Check 1: 4 of 6 right" })).toBeAttached();

  // Dragging is free in every direction: back to the titles list, then onto a full card, which swaps the two.
  await drag(page, game, "Tanganyika laughter epidemic", "tray");
  await expect(game.getByRole("button", { name: "Tanganyika laughter epidemic, not placed yet" })).toBeVisible();
  await drag(page, game, "Tanganyika laughter epidemic", 2);
  await expect(game.getByRole("button", { name: "Dancing plague of 1518, not placed yet" })).toBeVisible();
  await drag(page, game, "Dancing plague of 1518", 5);
  await expect(card(game, 2).locator(".card-head")).toContainText("Tanganyika laughter epidemic");
  await checkButton.tap();

  const label = "Solved in 2/4";
  const sheet = results(page);
  await expect(sheet).toContainText(label);
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await sharedBody(page)).toBe("🟪🟪🟪🟪⬛⬛\n🟪🟪🟪🟪🟪🟪 🐾🐾");

  // Reopening the finished puzzle shows every contents list with its true article and its source.
  await page.reload();
  await expect(sheet).toContainText(label);
  // The restored game re-sends its result as its review renders, which reopens the sheet: collapse it after.
  await expect(game.locator(".card.matched")).toHaveCount(6);
  await settled(page);
  await collapseResults(page);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await expect(game.locator(".card.matched")).toHaveCount(6);
  await expect(game.locator(".dock")).toBeHidden();
  await expect(card(game, 2)).toContainText("Right from check 2");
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

test("Tabby of Contents is knocked off after four wrong checks and reveals the answers", async ({ page }) => {
  const game = await openToday(page);
  // Alphabetical titles on A to F: none of them right.
  const titles = ["Anglo-Zanzibar War", "Dancing plague of 1518", "Emu War", "Larry (cat)", "Stubbs (cat)", "Tanganyika laughter epidemic"];
  for (const [i, t] of titles.entries()) await tapPlace(game, t, i);
  const checkButton = game.getByRole("button", { name: /^Check how many cards are right/ });
  await checkButton.tap();
  await expect(game.getByText("0 of 6 right. Bold choices.")).toBeVisible();
  // Three more wrong shelves, each a swap of two cards.
  for (const [a, b] of [["Anglo-Zanzibar War", 1], ["Emu War", 3], ["Stubbs (cat)", 5]] as const) {
    await tapPlace(game, a, b);
    await checkButton.tap();
  }
  const sheet = results(page);
  await expect(sheet).toContainText("Out of tries");
  expect(await sharedBody(page)).toBe(`${"⬛".repeat(6)}\n`.repeat(4).trimEnd() + " 😿");
  await collapseResults(page);
  await expect(game.locator(".card.missed")).not.toHaveCount(0);
  await expect(card(game, 0)).toContainText("Stubbs (cat)");
  await expect(card(game, 0)).toContainText("Your last pick was");
});

test.describe("on a 390×844 phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Tabby of Contents shows all six cards, all titles and Check at once", async ({ page }) => {
    const game = await openToday(page);
    const visibleTop = await page.locator(".topbar").evaluate((el) => el.getBoundingClientRect().bottom);
    const inView = async (box: { y: number; height: number } | null) => {
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(visibleTop);
      expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    };
    for (let i = 0; i < 6; i++) await inView(await card(game, i).boundingBox());
    const titles = game.locator(".rack [data-place-item]");
    await expect(titles).toHaveCount(6);
    for (let i = 0; i < 6; i++) await inView(await titles.nth(i).boundingBox());
    await inView(await game.getByRole("button", { name: /^Check how many cards are right/ }).boundingBox());
    // Cards never overlap the tray of titles, and nothing scrolls sideways or inside a box.
    const dockTop = (await game.locator(".dock").boundingBox())!.y;
    for (let i = 0; i < 6; i++) expect((await card(game, i).boundingBox())!.y + (await card(game, i).boundingBox())!.height).toBeLessThanOrEqual(dockTop + 1);
    expect(await noOverflow(game)).toBe(0);
    await expect.poll(() => innerScrollers(game)).toEqual([]);
  });
});
