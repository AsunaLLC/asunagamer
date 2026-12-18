import type { APIRequestContext, Page } from "@playwright/test";
import { type LevelCatalog, levelCatalogPath } from "@purrhaps/core";

/** Serve the level catalog with only `game`, so every spin lands on one of its levels. */
export async function spinOnly(page: Page, request: APIRequestContext, game: string): Promise<LevelCatalog> {
  const real = (await (await request.get(`/cdn/${levelCatalogPath()}`)).json()) as LevelCatalog;
  const only = { ...real, games: real.games.filter((g) => g.game.id === game) };
  if (!only.games.length) throw new Error(`${game} has no levels`);
  await page.route(`**/cdn/${levelCatalogPath()}`, (route) => route.fulfill({ json: only }));
  return only;
}
