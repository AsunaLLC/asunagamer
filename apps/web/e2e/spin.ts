import type { APIRequestContext, Page } from "@playwright/test";
import { type LevelCatalog, levelCatalogPath } from "@purrhaps/core";
import { manifest, TODAY } from "./queue";

/** Serve the level catalog with only `game`, so every spin lands on one of its levels. */
export async function spinOnly(page: Page, request: APIRequestContext, game: string): Promise<LevelCatalog> {
  const real = (await (await request.get(`/cdn/${levelCatalogPath()}`)).json()) as LevelCatalog;
  const only = { ...real, games: real.games.filter((g) => g.game.id === game) };
  if (!only.games.length) throw new Error(`${game} has no levels`);
  await page.route(`**/cdn/${levelCatalogPath()}`, (route) => route.fulfill({ json: only }));
  return only;
}

/** Leave today's free random game finished on this device, `at` (default: Day 1's test clock). The page must be on the site. */
export async function playedFreeGame(page: Page, request: APIRequestContext, at = "2026-12-25T01:00:00Z"): Promise<string> {
  const { puzzle, level } = (await manifest(request, TODAY)).freeLevel!;
  const key = `${puzzle.game.id}/${level.id}`;
  await saveSpin(page, puzzle.game.id, level.id, at);
  return key;
}

/** Save a finished random game on this device. */
export async function saveSpin(page: Page, game: string, level: string, completedAt: string): Promise<void> {
  const result = { game, level, gameTitle: "Finished", outcome: "won", tries: 1, maxTries: 3, scoreLabel: "Score 80", score: 80, perfect: false, completedAt };
  await page.evaluate(([k, r]) => localStorage.setItem("dg:spin:v1:results", JSON.stringify({ [k as string]: r })), [`${game}/${level}`, result] as const);
}
