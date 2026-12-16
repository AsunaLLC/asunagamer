import { expect, type Page, test } from "@playwright/test";
import { type DailyManifest, manifestPath } from "@purrhaps/core";
import { entryFor, FROZEN_NOW } from "./queue";
import { sharedBody } from "./share";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

const TITLE = "Curiosity";

/** Open Curiosity as "today" via the day simulator, wherever the queue put it. */
async function openCuriosity(page: Page) {
  const entry = await entryFor(page.request, "curiosity");
  test.skip(!entry, "Curiosity is not published. Assemble locally without --through.");
  const day = entry!.puzzleNumber;
  const manifest = (await (await page.request.get(`/cdn/${manifestPath(day)}`)).json()) as DailyManifest<{
    answer: string;
    fields: { label: string; value: string }[];
  }>;
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.goto("/");
  for (let i = 1; i < day; i++) {
    await page.getByRole("button", { name: "Next day →" }).tap();
    await expect(page.locator("main")).toHaveAttribute("data-puzzle-number", String(i + 1));
  }
  await page.getByRole("region", { name: TITLE }).getByRole("link", { name: "Play" }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  return { frame: page.frameLocator("iframe"), puzzle: manifest.puzzle };
}

async function start(page: Page) {
  const { frame, puzzle } = await openCuriosity(page);
  const intro = frame.getByRole("dialog", { name: `How to play ${TITLE}` });
  await expect(intro).toBeVisible({ timeout: 10_000 });
  await expect(intro.getByRole("figure", { name: "Demo" })).toBeVisible();
  await frame.getByRole("button", { name: "Start" }).tap();
  await expect(intro).toHaveCount(0);
  return { frame, puzzle };
}

const lives = (frame: ReturnType<Page["frameLocator"]>) => frame.locator(".kit-lives");

test("Curiosity peeks rows, resumes, forgives names, refuses free guesses and reviews the file", async ({ page }) => {
  const { frame, puzzle } = await start(page);
  await expect(frame.locator(".file-row")).toHaveCount(puzzle.fields.length);
  await expect(frame.locator(".redacted")).toBeVisible();
  await expect(lives(frame)).toHaveAttribute("aria-label", "6 lives left");

  const died = puzzle.fields.find((f) => f.label === "Died")!;
  await frame.getByRole("button", { name: "Peek at Died. Costs a life." }).tap();
  await expect(frame.locator(".file-row.open")).toContainText(died.value);
  await expect(lives(frame)).toHaveAttribute("aria-label", "5 lives left");

  // Mid-game reload: no intro, the peek is still there.
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dg:v3:state:curiosity"))).not.toBeNull();
  await page.reload();
  await expect(frame.locator(".file-row.open")).toContainText(died.value);
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(lives(frame)).toHaveAttribute("aria-label", "5 lives left");

  // Ambiguous and unknown names cost nothing.
  const input = frame.getByRole("combobox", { name: "Who is in the file?" });
  const pounce = frame.getByRole("button", { name: "Pounce", exact: true });
  await input.fill("Curie");
  await pounce.tap();
  await expect(frame.locator(".kit-message")).toHaveText("Which one? Pick a name.");
  await expect(frame.getByRole("option", { name: "Marie Curie" })).toBeVisible();
  await input.fill("Zzyzx Qwerty");
  await pounce.tap();
  await expect(frame.locator(".kit-message")).toContainText("Never heard of them");
  await expect(lives(frame)).toHaveAttribute("aria-label", "5 lives left");

  // A wrong pounce costs a life, and pouncing on them again doesn't.
  await input.fill("david bowie");
  await pounce.tap();
  await expect(frame.getByRole("list", { name: "Wrong pounces" })).toContainText("David Bowie");
  await expect(lives(frame)).toHaveAttribute("aria-label", "4 lives left");
  await input.fill("Bowie");
  await pounce.tap();
  await expect(frame.locator(".kit-message")).toHaveText("You already pounced on David Bowie.");
  await expect(lives(frame)).toHaveAttribute("aria-label", "4 lives left");

  // Pick the answer from the autocomplete.
  await input.fill(puzzle.answer.slice(0, 5));
  await frame.getByRole("option", { name: puzzle.answer }).tap();
  await expect(input).toHaveValue(puzzle.answer);
  await pounce.tap();

  const label = "Pounced after 1 peek, 1 miss";
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(label);
  await expect(dialog).not.toContainText(/\p{Extended_Pictographic}/u);
  expect(await sharedBody(page)).toBe("👀⬛🟪\n😼🐾🐾🐾🐾");

  // Finished reload: the review shows the whole file and the result isn't recorded twice.
  await page.reload();
  await expect(dialog).toContainText(label);
  await expect(dialog.getByTestId("stat-played")).toHaveText("1");
  await dialog.getByLabel("Close").tap();
  await expect(frame.locator(".file-name")).toHaveText(puzzle.answer);
  await expect(frame.locator(".file-row.unseen")).toHaveCount(puzzle.fields.length - 1);
  for (const f of puzzle.fields) await expect(frame.locator(".file")).toContainText(f.value);
  await expect(frame.locator(".review")).toContainText("Wrong pounces: David Bowie.");
  await expect(frame.locator(".review-source")).toContainText("Wikidata");
  await expect(frame.locator("main")).not.toContainText(/\p{Extended_Pictographic}/u);
});

test("Curiosity saves the last life for a pounce and knocks you off on a miss", async ({ page }) => {
  const { frame, puzzle } = await start(page);
  for (const f of puzzle.fields.slice(0, 5)) {
    await frame.getByRole("button", { name: `Peek at ${f.label}. Costs a life.` }).tap();
  }
  await expect(lives(frame)).toHaveAttribute("aria-label", "1 life left");
  const locked = frame.locator(".peek");
  await expect(locked).toHaveCount(puzzle.fields.length - 5);
  for (const b of await locked.all()) await expect(b).toBeDisabled();
  await expect(frame.locator(".kit-message")).toContainText("Last life");

  await frame.getByRole("combobox", { name: "Who is in the file?" }).fill("Elvis Presley");
  await frame.getByRole("button", { name: "Pounce", exact: true }).tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Knocked off");
  await expect(dialog).toContainText("Curiosity killed the cat");
  await dialog.getByLabel("Close").tap();
  await expect(frame.locator(".kit-message")).toContainText(`It was ${puzzle.answer}.`);
  await expect(frame.locator(".file-name")).toHaveText(puzzle.answer);
  await expect(frame.locator(".file-row.unseen")).toHaveCount(puzzle.fields.length - 5);
});
