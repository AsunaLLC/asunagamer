import { expect, type Page, test } from "@playwright/test";
import { latestPublishablePuzzleNumber } from "@purrhaps/core";
import { basket } from "../../../games/price-check/src/logic";

test.use({ viewport: { width: 390, height: 830 }, hasTouch: true, isMobile: true });

async function openDay(page: Page, day: number, name: string) {
  if (day > latestPublishablePuzzleNumber()) {
    const response = await page.request.get(`/cdn/daily/${day}/manifest.json`);
    test.skip(response.status() === 404, "Outside publication window. Assemble locally with --through 9.");
  }
  await page.clock.setFixedTime(new Date("2026-12-16T18:00:00Z"));
  await page.goto("/");
  for (let i = 1; i < day; i++) {
    await page.getByRole("button", { name: "Next day →" }).tap();
    await expect(page.locator("main")).toHaveAttribute("data-puzzle-number", String(i + 1));
  }
  await page.getByRole("region", { name }).getByRole("link", { name: "Play" }).tap();
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  return page.frameLocator("iframe");
}

async function reloadAfterSave(page: Page, day: number) {
  await expect.poll(() => page.evaluate((n) => localStorage.getItem(`dg:v2:state:${n}`), day)).not.toBeNull();
  await page.reload();
}

async function verifyResult(page: Page, score: string) {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(score);
  await page.reload();
  await expect(dialog).toContainText(score);
  await expect(dialog.getByTestId("stat-played")).toHaveText("1");
  await dialog.getByLabel("Close").tap();
  await page.getByRole("link", { name: "Purrhaps" }).tap();
  const today = page.locator("section.today");
  await expect(today).toContainText(score);
  await expect(today.locator(".today-sub b")).not.toBeEmpty();
  await expect(page.getByRole("link", { name: "View board" })).toBeVisible();
}

test("Runout saves a touch shot and clears in three without a tiebreaker", async ({ page }) => {
  const frame = await openDay(page, 2, "Runout");
  const table = frame.locator("canvas");
  const shoot = frame.getByRole("button", { name: "Shoot" });
  const shots = [[106, 360, 60], [216, 331, 65], [96, 146, 65]] as const;
  for (const [i, [x, y, power]] of shots.entries()) {
    const box = (await table.boundingBox())!;
    await table.tap({ position: { x: (x + 16) * box.width / 332, y: (y + 16) * box.height / 512 } });
    await frame.getByRole("slider").fill(String(power));
    await shoot.tap();
    if (i === 0) await reloadAfterSave(page, 2);
    if (i < 2) await expect(frame.locator("main")).toContainText(`Aim for ${8 + i}`);
  }
  await verifyResult(page, "3 shots · Perfect!");
});

test("Time Warp opens on its intro, reorders via drag and reviews both orders", async ({ page }) => {
  const catalog = await (await page.request.get("/cdn/daily/catalog.json")).json();
  const day: number = catalog.entries.find((e: { title: string }) => e.title === "Time Warp").puzzleNumber;
  const frame = await openDay(page, day, "Time Warp");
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
  // Live reflow moves the dragged item to position #1 before release.
  await expect(cards.first()).toContainText(secondLabel);
  await page.mouse.up();
  await reloadAfterSave(page, day);
  await expect(cards.first()).toContainText(secondLabel);
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await frame.getByText("Lock in order").tap();
  const label = "11/28 pairs in purrfect order";
  await expect(page.getByRole("dialog")).toContainText(label);

  // Reopening the finished puzzle restores the review: real timeline with dates, then the player's order.
  await page.reload();
  const review = frame.getByRole("region", { name: "Your result" });
  // The restored game re-sends its result (reopening the dialog) as the review renders.
  await expect(review).toContainText(label);
  await page.getByRole("dialog").getByLabel("Close").tap();
  const rows = review.locator(".tw-row");
  await expect(rows).toHaveCount(8);
  await expect(rows.first()).toContainText("Nov 22, 1995");
  await expect(rows.first()).toContainText("Toy Story");
  await expect(rows.first()).toContainText("you #7");
  await review.getByRole("tab", { name: "Your order" }).tap();
  await expect(rows.first()).toContainText(secondLabel);
  await expect(frame.locator(".order-card")).toHaveCount(0);

  await page.reload();
  await verifyResult(page, label);
  const share = page.getByLabel("Your result");
  await expect(share).toHaveText(/^\S+ [🟪🟧⬛]{8} 🐾$/u);
  await expect(share).not.toContainText(secondLabel);
});

test("Price Check opens on its intro, restores a partial receipt and wins without exact prices", async ({ page }) => {
  const catalog = (await (await page.request.get("/cdn/daily/catalog.json")).json()) as {
    entries: { puzzleNumber: number; title: string }[];
  };
  const day = catalog.entries.find((e) => e.title === "Price Check")?.puzzleNumber ?? 0;
  test.skip(day === 0, "Price Check is not scheduled.");
  const frame = await openDay(page, day, "Price Check");
  await frame.getByRole("button", { name: "Start" }).tap();
  // Four exact prices and one at double the price (0%) still clear the 60% bar.
  const guesses = basket(day).map((item, i) => ((i === 4 ? item.cents * 2 : item.cents) / 100).toFixed(2));
  for (const [i, guess] of guesses.entries()) {
    await frame.getByRole("textbox").fill(guess);
    await frame.getByText("Check price").tap();
    if (i === 0) await reloadAfterSave(page, day);
    await expect(frame.locator(".receipt").nth(i + 1)).toContainText(i === 4 ? "0.0%" : "100.0%");
  }
  await expect(frame.getByText("Beat Mewtex's 60% bar.")).toBeAttached();
  await verifyResult(page, "80.0% accuracy");
  await page.getByRole("link", { name: "View board" }).tap();
  await expect(page.frameLocator("iframe").locator(".receipt")).toHaveCount(6);
});

test("One Under banks around the bumpers, saves a hole in one and keeps its scorecard", async ({ page }) => {
  const catalog = await (await page.request.get("/cdn/daily/catalog.json")).json();
  const day = catalog.entries.find((e: { game: { id: string } }) => e.game.id === "one-under").puzzleNumber;
  const game = await openDay(page, day, "One Under");
  await game.getByRole("dialog", { name: "How to play One Under" }).getByRole("button", { name: "Start" }).tap();
  const canvas = game.locator("canvas");
  const box = (await canvas.boundingBox())!;
  await canvas.tap({ position: { x: 296 * box.width / 332, y: 40 * box.height / 512 } });
  await game.getByRole("slider").fill("66");
  await game.getByRole("button", { name: "Putt" }).tap();
  const card = game.getByRole("region", { name: "Scorecard: 1 stroke · hole in one" });
  await expect(card).toContainText("Par 3");
  await page.reload();
  await expect(card).toBeVisible();
  await expect(game.getByRole("dialog", { name: "How to play One Under" })).toHaveCount(0);
  await verifyResult(page, "1 stroke · hole in one");
  await expect(page.locator("section.today")).toContainText("🐾⛳");
});

test("Odd One Out locks in one pounce per round across reloads and reviews every round", async ({ page }) => {
  const catalog = await (await page.request.get("/cdn/daily/catalog.json")).json();
  const day: number = catalog.entries.find((e: { title: string }) => e.title === "Odd One Out").puzzleNumber;
  const game = await openDay(page, day, "Odd One Out");
  await game.getByRole("button", { name: "Start" }).tap();
  const picks = ["Fennec", "June", "Bergen", "Fe", "Rotorcraft", "Triton"];
  for (const [i, name] of picks.entries()) {
    const item = game.getByRole("button", { name, exact: true });
    await item.tap();
    await expect(item).toHaveAttribute("aria-pressed", "true");
    await game.getByRole("button", { name: "Pounce!" }).tap();
    if (i === 0) await reloadAfterSave(page, day);
    if (i < 5) await game.getByText("Next round").tap();
  }
  await verifyResult(page, "5/6 misfits caught");
  // Spoiler-free share card: one mark per round.
  await expect(page.getByLabel("Your result")).toHaveText("🐾⬛🐾🐾🐾🐾");
  await page.getByRole("link", { name: "View board" }).tap();
  await page.getByRole("dialog").getByLabel("Close").tap();
  const rounds = game.getByRole("list", { name: "Every round" }).locator(".review-round");
  await expect(rounds).toHaveCount(6);
  await expect(rounds.nth(1)).toContainText("You pounced on June. The misfit was August.");
  await expect(rounds.nth(1)).toContainText("Months with 30 days");
});

test("Ricochet gives one launch, counts unique paw prints and reviews the board", async ({ page }) => {
  let day = 0;
  for (let n = 1; n <= 60 && !day; n++) {
    const response = await page.request.get(`/cdn/daily/${n}/manifest.json`);
    if (response.ok() && (await response.json()).game?.id === "ricochet") day = n;
  }
  test.skip(!day, "Ricochet is not scheduled in the published window.");
  const game = await openDay(page, day, "Ricochet");
  await game.getByRole("button", { name: "Start" }).tap();
  await game.getByRole("slider").fill("100");
  await game.getByRole("button", { name: "Launch" }).tap();
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 9000 });
  const review = game.getByRole("region", { name: "Results review" });
  await expect(review).toContainText("2 lit");
  await expect(review).toContainText("10 missed");
  await verifyResult(page, "2 of 12 paw prints");
});

test("Six Degrees opens on its intro, restores the first link and reviews the shortest trail", async ({ page, request }) => {
  const { entries } = await (await request.get("/cdn/daily/catalog.json")).json() as { entries: { puzzleNumber: number; title: string }[] };
  const day = entries.find((entry) => entry.title === "Six Degrees")!.puzzleNumber;
  const game = await openDay(page, day, "Six Degrees");
  await expect(game.getByRole("dialog", { name: "How to play Six Degrees" })).toBeVisible();
  await game.getByRole("button", { name: "Start" }).tap();
  await game.getByText("Catch Me If You Can").tap();
  await reloadAfterSave(page, day);
  await expect(game.getByRole("dialog")).toHaveCount(0);
  await game.getByText("The Wolf of Wall Street").tap();
  await game.getByRole("button", { name: /Barbie/ }).tap();
  await expect(game.getByText("That’s the shortest trail there is.", { exact: false })).toBeVisible();
  await verifyResult(page, "3 links · shortest trail!");
});

test("Ranked scores the eight planets by equatorial diameter", async ({ page }) => {
  // Find Ranked's day by title so schedule changes don't break the test.
  await page.goto("/games/");
  const row = page.locator(".game-row", { hasText: "Ranked" });
  const day = Number(await row.getAttribute("data-puzzle-number"));
  const game = await openDay(page, day, "Ranked");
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
  const review = game.getByRole("table", { name: "28/28 pairs in order" });
  await expect(review.locator(".review-pick.hit")).toHaveCount(8);
  await expect(review.locator(".review-truth").first()).toContainText("Jupiter");
  await expect(review.locator(".review-truth").first()).toContainText("142,984 km");
  // Reopening a finished puzzle skips the intro and keeps the review.
  await page.reload();
  await expect(review.locator(".review-pick.hit")).toHaveCount(8);
  await expect(game.getByRole("dialog", { name: "How to play Ranked" })).toHaveCount(0);
  await verifyResult(page, "28/28 pairs in order");
});
