import { expect, test } from "./fixtures";

// TEMPORARY page (remove with app/all-games/): every game, including games that so far only have library levels.
test("Browse all games lists every library game with a link to each of its levels", async ({ page, request }) => {
  const catalog = (await (await request.get("/cdn/levels/catalog.json")).json()) as {
    games: { game: { id: string }; title: string; levels: { id: string }[] }[];
  };
  expect(catalog.games.length).toBeGreaterThan(0);

  await page.goto("/all-games/");
  for (const g of catalog.games) {
    const card = page.locator(`.game-index-card[data-game-id="${g.game.id}"]`);
    await expect(card, g.game.id).toBeVisible();
    await expect(card.locator("a[data-level]")).toHaveCount(g.levels.length);
  }

  // One row per game: its daily puzzles ("Daily #13"), then its levels ("Level 1").
  for (const card of await page.locator(".game-index-card").all()) {
    const pills = (await card.locator(".game-index-puzzles a").allInnerTexts()).map((t) => t.trim());
    for (const pill of pills) expect(pill).toMatch(/^(Daily #\d+( · puzzle \d)?|Level \d+)$/);
    const firstLevel = pills.findIndex((t) => t.startsWith("Level"));
    if (firstLevel >= 0) expect(pills.slice(firstLevel).every((t) => t.startsWith("Level"))).toBe(true);
  }

  const first = catalog.games[0]!;
  const card = page.locator(`.game-index-card[data-game-id="${first.game.id}"]`);
  await card.locator(`a[data-level="${first.levels[0]!.id}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/spin/\\?game=${first.game.id}&level=${first.levels[0]!.id}$`));
  await expect(page.locator("iframe")).toHaveCount(1);
});
