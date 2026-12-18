import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { FROZEN_NOW, serveAsToday } from "./queue";
import { collapseResults, results } from "./results";
import { sharedBody } from "./share";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

const TITLE = "Purrsona";

/** Open Purrsona as today's first puzzle, wherever the queue put it. */
async function openPurrsona(page: Page) {
  await page.clock.setFixedTime(FROZEN_NOW);
  const slot = await serveAsToday(page, page.request, "curiosity");
  await page.goto("/");
  await page.locator("section.today").getByRole("link", { name: "Play", exact: true }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  const puzzle = slot.puzzle as { answer: string; fields: { label: string; value: string }[] };
  return { frame: page.frameLocator("iframe"), puzzle };
}

async function start(page: Page) {
  const { frame, puzzle } = await openPurrsona(page);
  const intro = frame.getByRole("dialog", { name: `How to play ${TITLE}` });
  await expect(intro).toBeVisible({ timeout: 10_000 });
  await expect(intro.getByRole("figure", { name: "Demo" })).toBeVisible();
  await frame.getByRole("button", { name: "Start" }).tap();
  await expect(intro).toHaveCount(0);
  return { frame, puzzle };
}

const lives = (frame: ReturnType<Page["frameLocator"]>) => frame.locator(".kit-lives");

test("Purrsona reveals rows, resumes, forgives names, refuses free guesses and reviews the file", async ({ page }) => {
  const { frame, puzzle } = await start(page);
  await expect(frame.locator(".file-row")).toHaveCount(puzzle.fields.length);
  await expect(frame.locator(".redacted")).toBeVisible();
  await expect(lives(frame)).toHaveAttribute("aria-label", "6 lives left");
  await expect(frame.locator(".lives-count")).toHaveText("6 lives left");
  await expect(frame.locator(".kit-message")).toHaveText("Reveal a row, or guess if you know.");

  const died = puzzle.fields.find((f) => f.label === "Died")!;
  await frame.getByRole("button", { name: "Reveal Died. Costs a life." }).tap();
  await expect(frame.locator(".file-row.open")).toContainText(died.value);
  await expect(lives(frame)).toHaveAttribute("aria-label", "5 lives left");
  await expect(frame.locator(".lives-count")).toHaveText("5 lives left");

  // Mid-game reload: no intro, the revealed row is still there.
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v3:state:curiosity"))).not.toBeNull();
  await page.reload();
  await expect(frame.locator(".file-row.open")).toContainText(died.value);
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(lives(frame)).toHaveAttribute("aria-label", "5 lives left");

  // Ambiguous and unknown names cost nothing.
  const input = frame.getByRole("combobox", { name: "Who is in the file?" });
  const guess = frame.getByRole("button", { name: "Guess", exact: true });
  await input.fill("Curie");
  await guess.tap();
  await expect(frame.locator(".kit-message")).toHaveText("Which one? Pick a name from the list.");
  await expect(frame.getByRole("option", { name: "Marie Curie" })).toBeVisible();
  await input.fill("Zzyzx Qwerty");
  await guess.tap();
  await expect(frame.locator(".kit-message")).toContainText("isn't on the list, so no life lost");
  await expect(lives(frame)).toHaveAttribute("aria-label", "5 lives left");

  // A wrong guess costs a life, and guessing them again doesn't.
  await input.fill("david bowie");
  await guess.tap();
  await expect(frame.getByRole("list", { name: "Wrong guesses" })).toContainText("David Bowie");
  await expect(frame.locator(".kit-message")).toHaveText("Not David Bowie. Reveal another row, or guess.");
  await expect(lives(frame)).toHaveAttribute("aria-label", "4 lives left");
  await input.fill("Bowie");
  await guess.tap();
  await expect(frame.locator(".kit-message")).toHaveText("You already guessed David Bowie. No life lost.");
  await expect(lives(frame)).toHaveAttribute("aria-label", "4 lives left");

  // Pick the answer from the autocomplete.
  await input.fill(puzzle.answer.slice(0, 5));
  await frame.getByRole("option", { name: puzzle.answer }).tap();
  await expect(input).toHaveValue(puzzle.answer);
  // Plain words for every control and status: no cat jargon for the mechanics.
  await expect(frame.locator("main")).not.toContainText(/pounc|peek/i);
  await guess.tap();

  const label = "Solved in 3/6";
  const sheet = results(page);
  await expect(sheet).toContainText(label);
  await expect(sheet).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await sharedBody(page)).toBe("👀⬛🟪\n😼🐾🐾🐾🐾");

  // Finished reload: the review shows the whole file and the result isn't recorded twice.
  await page.reload();
  await expect(sheet).toContainText(label);
  await expect(sheet.getByTestId("stat-played")).toHaveText("1");
  await collapseResults(page);
  await expect(frame.locator(".file-name")).toHaveText(puzzle.answer);
  await expect(frame.locator(".file-row.unseen")).toHaveCount(puzzle.fields.length - 1);
  for (const f of puzzle.fields) await expect(frame.locator(".file")).toContainText(f.value);
  // The results sheet owns the score, lives and Mewtex's reaction; the game shows only the review.
  await expect(frame.locator("main")).not.toContainText(label);
  await expect(frame.locator(".kit-message")).toBeHidden();
  await expect(frame.locator(".status")).toBeHidden();
  await expect(frame.locator(".review")).toContainText("You revealed 1 of");
  await expect(frame.locator(".review")).toContainText("Wrong guesses: David Bowie.");
  await expect(frame.locator(".review-source")).toContainText("Wikidata");
  await expect(frame.locator("main")).not.toContainText(/\p{Extended_Pictographic}/u);
});

test("Purrsona saves the last life for a guess and knocks you off on a miss", async ({ page }) => {
  const { frame, puzzle } = await start(page);
  for (const f of puzzle.fields.slice(0, 5)) {
    await frame.getByRole("button", { name: `Reveal ${f.label}. Costs a life.` }).tap();
  }
  await expect(lives(frame)).toHaveAttribute("aria-label", "1 life left");
  const locked = frame.locator(".peek");
  await expect(locked).toHaveCount(puzzle.fields.length - 5);
  for (const b of await locked.all()) await expect(b).toBeDisabled();
  await expect(frame.locator(".kit-message")).toHaveText("Last life: you can only guess now.");
  await expect(frame.locator(".lives-count")).toHaveText("1 life left");

  await frame.getByRole("combobox", { name: "Who is in the file?" }).fill("Elvis Presley");
  await frame.getByRole("button", { name: "Guess", exact: true }).tap();
  const sheet = results(page);
  await expect(sheet).toContainText("Knocked off");
  await expect(sheet).toContainText("Out of tries");
  await collapseResults(page);
  await expect(frame.locator(".kit-message")).toBeHidden();
  await expect(frame.locator("main")).not.toContainText("Out of tries");
  await expect(frame.locator(".file-name")).toHaveText(puzzle.answer);
  await expect(frame.locator(".file-row.unseen")).toHaveCount(puzzle.fields.length - 5);
  await expect(frame.locator(".review")).toContainText("You revealed 5 of");
  await expect(frame.locator(".review")).toContainText("Wrong guesses: Elvis Presley.");
});

test.describe("on a 320×560 phone", () => {
  test.use({ viewport: { width: 320, height: 560 } });

  /** Elements in the game that scroll on their own, plus the game document if it does. */
  const gameScrollers = (page: Page) =>
    page.frames().find((f) => f !== page.mainFrame())!.evaluate(() => {
      const out: string[] = [];
      const doc = document.scrollingElement ?? document.documentElement;
      if (doc.scrollHeight > doc.clientHeight + 1) out.push(`document ${doc.scrollHeight}/${doc.clientHeight}`);
      for (const el of document.querySelectorAll<HTMLElement>("body *")) {
        const style = getComputedStyle(el);
        if (/auto|scroll/.test(style.overflowY + style.overflowX) && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) {
          out.push(`${el.tagName.toLowerCase()}.${el.className}`);
        }
        if (/sticky|fixed/.test(style.position) && !el.closest(".kit-intro")) out.push(`pinned ${el.className}`);
      }
      return out;
    });
  const pageScrolls = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollHeight > window.innerHeight);

  test("Purrsona grows with its file: only the page scrolls, in play and in the review", async ({ page }) => {
    const { frame, puzzle } = await start(page);
    await expect.poll(() => gameScrollers(page)).toEqual([]);
    await expect.poll(() => pageScrolls(page)).toBe(true);

    await frame.getByRole("button", { name: `Reveal ${puzzle.fields.at(-1)!.label}. Costs a life.` }).tap();
    const input = frame.getByRole("combobox", { name: "Who is in the file?" });
    await input.fill("Curie");
    await frame.getByRole("button", { name: "Guess", exact: true }).tap();
    await expect(frame.getByRole("option", { name: "Marie Curie" })).toBeInViewport();
    await expect.poll(() => gameScrollers(page)).toEqual([]);

    for (const name of ["Elvis Presley", "David Bowie", "Madonna", "Prince", "Cher"]) {
      await input.fill(name);
      await frame.getByRole("button", { name: "Guess", exact: true }).tap();
    }
    await expect(results(page)).toContainText("Out of tries");
    await collapseResults(page);
    await expect(frame.locator(".review-source")).toContainText("Wikidata");
    await expect.poll(() => gameScrollers(page)).toEqual([]);
    await expect.poll(() => pageScrolls(page)).toBe(true);
  });
});
