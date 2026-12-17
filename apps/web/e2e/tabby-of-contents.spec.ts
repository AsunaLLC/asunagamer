import { expect, type FrameLocator, type Page, test } from "@playwright/test";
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
  return game;
}

const card = (game: FrameLocator, n: number) => game.locator(`[data-place-target="card-${n}"]`);
const tagFor = (game: FrameLocator, title: string) => game.locator("[data-place-item]").filter({ hasText: title }).first();

/**
 * The primary gesture: drag a title tag onto a card (or "tray") with the pointer. If the target is
 * off-screen, hold the pointer at the screen edge so the page scrolls while dragging, as a player would.
 */
async function drag(page: Page, game: FrameLocator, title: string, to: number | "tray") {
  const tag = tagFor(game, title);
  await tag.scrollIntoViewIfNeeded();
  const from = (await tag.boundingBox())!;
  const target = to === "tray" ? game.locator(".dock") : card(game, to);
  const dockTop = (await game.locator(".dock").boundingBox())!.y;
  const frameTop = (await page.locator('iframe[title="Daily puzzle"]').boundingBox())!.y;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 12, { steps: 3 });
  for (let i = 0; i < 120; i++) {
    const box = (await target.boundingBox())!;
    const y = to === "tray" ? box.y + 12 : box.y + 28; // a card's header, or the dock's top strip
    // Drop only once the target sits clear of the edge-scroll zones, so the page has stopped moving.
    if (to === "tray" || (y > frameTop + 80 && y < dockTop - 70)) {
      await page.mouse.move(box.x + box.width / 2, y, { steps: 8 });
      // Edge scrolling may still have been moving the page: let it settle, then aim again.
      await page.waitForTimeout(120);
      const settled = (await target.boundingBox())!;
      await page.mouse.move(settled.x + settled.width / 2, to === "tray" ? settled.y + 12 : settled.y + 28, { steps: 2 });
      break;
    }
    await page.mouse.move(160, y <= frameTop + 80 ? frameTop + 10 : dockTop - 20, { steps: 2 });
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
  const game = await openToday(page);
  expect(await noOverflow(game)).toBe(0);
  const triesLeft = game.locator(".tries-left");

  await drag(page, game, "Emu War", 1);
  await expect(card(game, 1).locator(".card-head")).toContainText("Emu War");
  await expect(triesLeft).toHaveText("4 tries left"); // moving titles is free

  // A real finger drags a title up from the list of titles to place.
  await card(game, 0).evaluate((el) => el.scrollIntoView({ block: "start" }));
  const stubbs = tagFor(game, "Stubbs (cat)");
  await stubbs.scrollIntoViewIfNeeded();
  const s0 = (await stubbs.boundingBox())!;
  const a = (await card(game, 0).boundingBox())!;
  const touch = await finger(page);
  await touch.down(s0.x + s0.width / 2, s0.y + s0.height / 2);
  for (let i = 1; i <= 8; i++) await touch.move(s0.x + s0.width / 2 + ((a.x + 120 - s0.x - s0.width / 2) * i) / 8, s0.y + ((a.y + 28 - s0.y) * i) / 8);
  await touch.up();
  await expect(card(game, 0).locator(".card-head")).toContainText("Stubbs (cat)");

  // Keyboard: Enter picks a title up, Enter on a slot puts it there.
  await game.getByRole("button", { name: "Anglo-Zanzibar War, not placed yet" }).focus();
  await page.keyboard.press("Enter");
  await expect(game.getByRole("button", { name: "Anglo-Zanzibar War, not placed yet" })).toHaveAttribute("aria-pressed", "true");
  await game.getByRole("button", { name: "Card D: no title yet" }).focus();
  await page.keyboard.press("Enter");
  await expect(card(game, 3).locator(".card-head")).toContainText("Anglo-Zanzibar War");

  // A reload mid-game skips the intro and keeps the placed titles (once the host has stored them).
  const saved = () => page.evaluate(() => localStorage.getItem("dg:v3:state:tabby-of-contents") ?? "");
  await expect.poll(saved).toContain("[0,1,null,3,null,null]");
  await page.reload();
  await expect(card(game, 3).locator(".card-head")).toContainText("Anglo-Zanzibar War");
  await expect(game.getByRole("dialog")).toHaveCount(0);

  const checkButton = game.getByRole("button", { name: /^Check how many cards are right/ });
  await expect(checkButton).toBeDisabled();
  await tapPlace(game, "Larry (cat)", 4);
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
    const inView = async (box: { y: number; height: number } | null) => {
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(0);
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
    const innerScrollers = await game.locator("body").evaluate(() =>
      [...document.querySelectorAll("body *")].filter((e) => {
        const s = getComputedStyle(e);
        return /(auto|scroll)/.test(s.overflowX + s.overflowY) && (e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight);
      }).length,
    );
    expect(innerScrollers).toBe(0);
  });
});
