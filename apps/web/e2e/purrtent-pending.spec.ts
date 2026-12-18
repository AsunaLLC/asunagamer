import { type FrameLocator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { choicesOf, pawsOf, type Puzzle } from "../../../games/purrtent-pending/src/logic";
import { settled } from "./layout";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

const TITLE = "Purrtent Pending";
const STATE_KEY = "dg:v3:state:purrtent-pending";

async function open(page: Page, request: Parameters<typeof serveAsToday>[1]) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const manifest = await serveAsToday(page, request, "purrtent-pending");
  await page.goto("/");
  await page.locator("section.today").getByRole("link", { name: "Play", exact: true }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  const puzzle = manifest.puzzle as Puzzle;
  return { frame: page.frameLocator("iframe"), puzzle, paws: pawsOf(puzzle, manifest.maxTries) };
}

const chip = (frame: FrameLocator, id: string) => frame.locator(".chip").filter({ has: frame.locator(".chip-id", { hasText: new RegExp(`^${id}$`) }) });
const badge = (frame: FrameLocator, id: string) => frame.locator(`.board-frame .badge[data-part="${id}"]`);
const runButton = (frame: FrameLocator) => frame.getByRole("button", { name: "Run", exact: true });
const spentPaws = (frame: FrameLocator) => frame.locator(".footer .kit-paw.spent");

/** Taps are ignored while a run animates. */
const idle = (frame: FrameLocator) => expect(frame.locator(".board.animating")).toHaveCount(0);

/** Drag from the start badge across the parts with the mouse (pointer events, as a finger would). */
async function trace(page: Page, frame: FrameLocator, ids: string[]) {
  await idle(frame);
  await settled(page);
  const centre = async (id: string) => {
    const b = (await frame.locator(`.board-frame .badge[data-part="${id}"]`).boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2] as const;
  };
  const [x0, y0] = await centre(ids[0]!);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (const id of ids.slice(1)) {
    const [x, y] = await centre(id);
    await page.mouse.move(x, y, { steps: 8 });
  }
  await page.mouse.up();
}

/** Lay out a machine's chain by tapping chips (or the badges on the drawing), then run it. */
async function runMachine(frame: FrameLocator, links: string[], via: "chips" | "badges" = "chips") {
  await idle(frame);
  for (const id of links) {
    const target = via === "chips" ? chip(frame, id) : badge(frame, id);
    if ((await chip(frame, id).getAttribute("aria-pressed")) === "true") continue;
    await target.tap();
  }
  await expect(runButton(frame)).toBeEnabled();
  await runButton(frame).tap();
}

test("Purrtent Pending: trace the motion, jam, resume, then run every machine and review", async ({ page, request }) => {
  const { frame, puzzle, paws } = await open(page, request);
  await expect(frame.getByRole("dialog", { name: `How to play ${TITLE}` })).toBeVisible({ timeout: 10_000 });
  await expect(frame.getByRole("figure", { name: "Demo" })).toBeVisible();
  await frame.getByRole("button", { name: "Start" }).tap();

  const [first, ...rest] = puzzle.machines;
  const m = first!;
  await expect(frame.getByRole("tab")).toHaveCount(puzzle.machines.length);
  await expect(runButton(frame)).toBeDisabled();

  // A decoy in the first spot jams at part 1; a run uses a try and the log shows it.
  const decoy = choicesOf(m).find((id) => !m.chain.includes(id))!;
  const jam = [decoy, ...m.chain.slice(1)];
  await runMachine(frame, jam, "badges");
  await expect(frame.locator(".kit-message")).toContainText("Jammed at part 1");
  await expect(spentPaws(frame)).toHaveCount(1);
  await expect(frame.locator(".tries-left")).toHaveText(`${paws - 1} tries left`);
  await expect(frame.locator(".run")).toHaveCount(1);
  await expect(frame.locator(".run .run-verdict")).toHaveText("Jammed at 1");
  // That exact layout can't be run twice.
  await idle(frame);
  for (const id of jam) await chip(frame, id).tap();
  await expect(runButton(frame)).toBeDisabled();
  await expect(frame.locator(".kit-message")).toContainText("already ran this order");

  // Mid-game reload resumes without the intro and keeps the run.
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STATE_KEY)).toContain(decoy);
  await page.reload();
  await expect(frame.locator(".run")).toHaveCount(1, { timeout: 10_000 });
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(spentPaws(frame)).toHaveCount(1);

  // The primary gesture: drag from the hand through the real chain, then run it.
  await trace(page, frame, [m.start, ...m.chain]);
  for (const [i, id] of m.chain.entries()) await expect(chip(frame, id).locator(".chip-order")).toHaveText(String(i + 1));
  await runButton(frame).tap();
  await expect(frame.getByRole("tab").first()).toContainText("Solved");
  for (const other of rest) {
    await expect(frame.getByRole("tab", { selected: true })).toContainText(other.title.replace(/\.$/, ""));
    await runMachine(frame, other.chain);
  }

  const tries = puzzle.machines.length + 1;
  const label = `${tries} runs · par ${puzzle.machines.length}`;
  const sheet = results(page);
  await expect(sheet).toContainText(label);
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  const rows = puzzle.machines.map((_, i) => (i === 0 ? "⚙️⬛🟪" : "⚙️🟪"));
  expect(await sharedBody(page)).toBe([...rows, "🐾".repeat(paws - tries)].join("\n"));
  await page.reload();
  await expect(sheet).toContainText(label);
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await collapseResults(page);

  const review = frame.getByRole("region", { name: "Results review" });
  for (const x of puzzle.machines) await expect(review).toContainText(`US ${x.patent} · ${x.year}`);
  await expect(review).toContainText("Solved in 2 runs");
  await expect(runButton(frame)).toBeHidden();
});

test("Purrtent Pending: running out of tries is knocked off and the review shows how it works", async ({ page, request }) => {
  const { frame, puzzle, paws } = await open(page, request);
  await frame.getByRole("button", { name: "Start" }).tap({ timeout: 10_000 });

  // Every run puts a different decoy first, so each jams at once and none repeats.
  const m = puzzle.machines[0]!;
  const others = choicesOf(m);
  const layouts: string[][] = [];
  for (const a of others.filter((id) => !m.chain.includes(id)))
    for (const b of others) if (b !== a) layouts.push([a, b, ...others.filter((c) => c !== a && c !== b)].slice(0, m.chain.length));
  for (const [k, layout] of layouts.slice(0, paws).entries()) {
    await idle(frame);
    const current = await frame.locator(".chip[aria-pressed=true]").all();
    for (const c of current) await c.tap();
    await runMachine(frame, layout);
    await expect(spentPaws(frame)).toHaveCount(k + 1);
  }

  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Out of tries");
  await collapseResults(page);
  const review = frame.getByRole("region", { name: "Results review" });
  const start = m.parts.find((p) => p.id === m.start)!.name;
  await expect(review).toContainText(`${start} → `);
  await expect(review).toContainText("Not solved after");
});

/** Elements in the game that scroll on their own, and whether the game's own document scrolls. */
async function innerScrollers(page: Page): Promise<string[]> {
  const game = page.frames().find((f) => f !== page.mainFrame())!;
  return game.evaluate(() => {
    const out: string[] = [];
    const doc = document.scrollingElement ?? document.documentElement;
    if (doc.scrollHeight > doc.clientHeight + 1) out.push(`document ${doc.scrollHeight}/${doc.clientHeight}`);
    for (const node of document.querySelectorAll<HTMLElement>("body *")) {
      const style = getComputedStyle(node);
      if (/auto|scroll/.test(style.overflowY + style.overflowX) && node.scrollHeight > node.clientHeight + 1) out.push(node.className);
    }
    return out;
  });
}

test.describe("on a 320×560 phone", () => {
  test.use({ viewport: { width: 320, height: 560 } });

  test("Purrtent Pending: only the page scrolls, while playing, in the zoom and in the review", async ({ page, request }) => {
    const { frame, puzzle } = await open(page, request);
    await frame.getByRole("button", { name: "Start" }).tap({ timeout: 10_000 });
    await settled(page);
    await expect(runButton(frame)).toBeInViewport();
    await expect.poll(() => innerScrollers(page)).toEqual([]);

    for (const [i, m] of puzzle.machines.entries()) {
      if (i > 0) await expect(frame.getByRole("tab", { selected: true })).toContainText(m.title.replace(/\.$/, ""));
      await runMachine(frame, m.chain);
    }
    await collapseResults(page);
    const review = frame.getByRole("region", { name: "Results review" });
    await expect(review.locator(".review-item")).toHaveCount(puzzle.machines.length);
    await expect.poll(() => innerScrollers(page)).toEqual([]);

    // The last drawing's zoom opens on screen, one screen high, and the page (not the overlay) holds it.
    await page.evaluate(() => window.scrollTo(0, document.scrollingElement!.scrollHeight));
    const peek = review.locator(".review-peek").last();
    await peek.tap();
    const zoom = frame.getByRole("dialog");
    await expect(zoom.getByRole("button", { name: "Close" })).toBeInViewport();
    await expect(zoom.locator(".board-frame img")).toBeInViewport();
    await expect.poll(() => innerScrollers(page)).toEqual([]);
    await zoom.getByRole("button", { name: "Close" }).tap();
    await expect(zoom).toHaveCount(0);
    await expect(peek).toBeInViewport();
  });
});
