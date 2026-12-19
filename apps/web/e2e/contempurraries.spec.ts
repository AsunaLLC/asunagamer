import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { levelManifestPath } from "@purrhaps/core";
import { settled } from "./layout";
import { FROZEN_NOW } from "./queue";
import { collapseResults, results } from "./results";
import { spinOnly } from "./spin";

// Contempurraries ships with levels only (Mewtex schedules its days later), so these specs play
// its levels through the random spin, which runs the same game frame and results sheet as a day.

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

interface Person {
  id: string;
  name: string;
  born: number;
  died: number;
}
interface Payload {
  people: Person[];
  answer: string[];
}

async function level(page: Page, id: string): Promise<Payload> {
  const res = await page.request.get(`/cdn/${levelManifestPath("contempurraries", id)}`);
  expect(res.ok()).toBe(true);
  const json = (await res.json()) as { puzzle: { puzzle: Payload } };
  return json.puzzle.puzzle;
}

async function open(page: Page, id = "l1") {
  await page.clock.setFixedTime(FROZEN_NOW);
  await spinOnly(page, page.request, "contempurraries");
  await page.goto(`/spin/?game=contempurraries&level=${id}`);
  const game = page.frameLocator('iframe[title="Random game"]');
  await expect(game.getByRole("dialog", { name: "How to play Contempurraries" })).toBeVisible({ timeout: 10_000 });
  await expect(game.getByRole("figure", { name: "Demo" })).toBeVisible();
  await game.getByRole("button", { name: "Start" }).tap();
  await settled(page);
  return game;
}

const overlaps = (a: Person, b: Person) => Math.max(a.born, b.born) < Math.min(a.died, b.died);

/** People ids per dot that draw a different web from the answer: the answer with the k-th web-changing swap. */
function wrongBoard(p: Payload, k: number): string[] {
  const byId = new Map(p.people.map((x) => [x.id, x]));
  const web = (board: string[]) => {
    let key = "";
    for (let a = 0; a < board.length; a++) for (let b = a + 1; b < board.length; b++) key += overlaps(byId.get(board[a]!)!, byId.get(board[b]!)!) ? "1" : "0";
    return key;
  };
  const target = web(p.answer);
  let seen = 0;
  for (let a = 0; a < p.answer.length; a++)
    for (let b = a + 1; b < p.answer.length; b++) {
      const w = [...p.answer];
      [w[a], w[b]] = [w[b]!, w[a]!];
      if (web(w) !== target && seen++ === k) return w;
    }
  throw new Error("no wrong swap");
}

const spot = (game: FrameLocator, dot: number) => game.locator(`[data-place-target="dot-${dot}"] > *`);
const tagFor = (game: FrameLocator, name: string) => game.locator("[data-place-item]").filter({ hasText: name }).first();

/**
 * The primary gesture: drag a name onto a dot (or back to the list) with the pointer. Off-screen
 * targets are reached as a player would: hold near the screen's edge and let the page scroll.
 */
async function drag(page: Page, game: FrameLocator, name: string, to: number | "tray") {
  const tag = tagFor(game, name);
  await tag.scrollIntoViewIfNeeded();
  await settled(page);
  const from = (await tag.boundingBox())!;
  const target = to === "tray" ? game.locator(".dock") : spot(game, to);
  const screen = page.viewportSize()!.height;
  const visibleTop = await page.locator(".topbar").evaluate((el) => el.getBoundingClientRect().bottom);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 12, { steps: 3 });
  for (let i = 0; i < 150; i++) {
    const box = (await target.boundingBox())!;
    const y = to === "tray" ? box.y + 12 : box.y + box.height / 2;
    if (y > visibleTop + 70 && y < screen - 70) {
      await page.mouse.move(box.x + box.width / 2, y, { steps: 8 });
      await settled(page);
      const still = (await target.boundingBox())!;
      await page.mouse.move(still.x + still.width / 2, to === "tray" ? still.y + 12 : still.y + still.height / 2, { steps: 2 });
      break;
    }
    await page.mouse.move(160, y <= visibleTop + 70 ? visibleTop + 10 : screen - 10, { steps: 2 });
    await page.waitForTimeout(40);
  }
  await page.mouse.up();
}

/** The fallback: tap a name, then a dot (or the name already on it, to swap). */
async function tapPlace(game: FrameLocator, name: string, dot: number) {
  await tagFor(game, name).tap();
  await spot(game, dot).tap();
}

/** Fill the board with `board` (people ids per dot) by tapping. */
async function fill(game: FrameLocator, p: Payload, board: string[]) {
  const nameOf = (id: string) => p.people.find((x) => x.id === id)!.name;
  for (const [dot, id] of board.entries()) {
    if ((await spot(game, dot).textContent())?.trim() === nameOf(id)) continue;
    await tapPlace(game, nameOf(id), dot);
    await expect(spot(game, dot)).toHaveText(nameOf(id));
  }
}

const noOverflow = (game: FrameLocator) => game.locator("html").evaluate((el) => el.scrollWidth - el.clientWidth);
const savedBoard = (page: Page) =>
  page.evaluate(() => Object.entries(localStorage).find(([k, v]) => k.startsWith("dg:spin:v1:") && v.includes('"board"'))?.[1] ?? "");

test("Contempurraries: drag names onto the web, resume, check, win and review", async ({ page }) => {
  test.setTimeout(90_000);
  const p = await level(page, "l1");
  const nameOf = (id: string) => p.people.find((x) => x.id === id)!.name;
  const game = await open(page);
  expect(await noOverflow(game)).toBe(0);
  const triesLeft = game.locator(".tries-left");
  await expect(triesLeft).toHaveText("4 tries left");
  await expect(game.locator(".web-lines line")).not.toHaveCount(0);

  // Drag: the primary gesture. Moving names is free.
  await drag(page, game, nameOf(p.answer[0]!), 0);
  await expect(spot(game, 0)).toHaveText(nameOf(p.answer[0]!));
  await drag(page, game, nameOf(p.answer[1]!), 1);
  await expect(spot(game, 1)).toHaveText(nameOf(p.answer[1]!));
  // Dot to dot swaps; back to the list clears.
  await drag(page, game, nameOf(p.answer[1]!), 0);
  await expect(spot(game, 0)).toHaveText(nameOf(p.answer[1]!));
  await expect(spot(game, 1)).toHaveText(nameOf(p.answer[0]!));
  await drag(page, game, nameOf(p.answer[0]!), "tray");
  await expect(game.getByRole("button", { name: `${nameOf(p.answer[0]!)}, not placed yet` })).toBeVisible();
  await expect(triesLeft).toHaveText("4 tries left");

  // Keyboard: Enter picks a name up, Enter on an empty dot puts it there.
  await game.getByRole("button", { name: `${nameOf(p.answer[2]!)}, not placed yet` }).focus();
  await page.keyboard.press("Enter");
  await expect(game.getByRole("button", { name: `${nameOf(p.answer[2]!)}, not placed yet` })).toHaveAttribute("aria-pressed", "true");
  await spot(game, 2).focus();
  await page.keyboard.press("Enter");
  await expect(spot(game, 2)).toHaveText(nameOf(p.answer[2]!));

  // A reload mid-game skips the intro and keeps the names.
  // Wait until the last move is saved (dot 1 is empty again, dot 3 is filled), not just any board.
  await expect.poll(() => savedBoard(page)).toMatch(/"board":\[\d+,null,\d+,null,null,null,null\],"checks":\[\]/);
  await page.reload();
  await expect(spot(game, 2)).toHaveText(nameOf(p.answer[2]!));
  await settled(page);
  await expect(game.getByRole("dialog")).toHaveCount(0);

  // Check needs every dot filled; then a wrong web costs a try and says only how many pairs are right.
  const checkButton = game.getByRole("button", { name: /^Check how many pairs are right/ });
  await expect(checkButton).toBeDisabled();
  await fill(game, p, wrongBoard(p, 0));
  await checkButton.tap();
  await expect(triesLeft).toHaveText("3 tries left");
  await expect(game.locator(".check-chip")).toHaveCount(1);
  await expect(game.locator(".check-chip")).toContainText(/\d+\/21 pairs/);
  await expect(checkButton).toBeDisabled(); // the same web again would be a wasted try

  await fill(game, p, p.answer);
  await checkButton.tap();
  const sheet = results(page);
  await expect(sheet).toContainText("Solved in 2/4");
  await expect(sheet).toContainText("Great");
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);

  // The review: the web as solved, everyone's lifetime and the sources.
  await expect(game.getByRole("heading", { name: "Your web" })).toBeVisible();
  await settled(page);
  await collapseResults(page);
  await expect(game.locator(".dock")).toBeHidden();
  await expect(game.locator(".web-lines line.wrong-line, .web-lines line.wrong-gap")).toHaveCount(0);
  await expect(game.locator(".life")).toHaveCount(7);
  await expect(game.getByText(/from Wikidata \(CC0\)/)).toBeVisible();
  expect(await noOverflow(game)).toBe(0);

  // The result survives a reload. (A finished spin level keeps only its result, not its board:
  // SpinStore.record drops the board, so the game itself reopens fresh rather than on its review.)
  await page.reload();
  await expect(sheet).toContainText("Solved in 2/4");
});

test("Contempurraries is knocked off after four wrong checks and shows the answer", async ({ page }) => {
  test.setTimeout(90_000);
  const p = await level(page, "l2");
  const game = await open(page, "l2");
  const checkButton = game.getByRole("button", { name: /^Check/ });
  for (let k = 0; k < 4; k++) {
    await fill(game, p, wrongBoard(p, k));
    await checkButton.tap();
    if (k === 3) {
      // The last check asks twice.
      await expect(game.getByText("Last check. Tap Check again to lock it in.")).toBeVisible();
      await checkButton.tap();
    }
  }
  const sheet = results(page);
  await expect(sheet).toContainText("Out of tries");
  await expect(sheet).toContainText("Knocked off");
  await collapseResults(page);
  await expect(game.getByRole("heading", { name: "Your last check" })).toBeVisible();
  await expect(game.getByRole("heading", { name: "The answer" })).toBeVisible();
  await expect(game.locator(".web-lines line.wrong-line, .web-lines line.wrong-gap")).not.toHaveCount(0);
  await expect(game.locator(".tag.answer")).toHaveCount(7);
  expect(await noOverflow(game)).toBe(0);
});
