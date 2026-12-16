import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { APIRequestContext, Page } from "@playwright/test";
import { type CatalogEntry, catalogPath, type DailyCatalog, type DailyManifest, manifestPath, puzzleNumberAt } from "@purrhaps/core";

/** Every spec freezes the clock here: 10am in Seattle on puzzle #1's day. */
export const FROZEN_NOW = new Date("2026-12-16T18:00:00Z");
export const TODAY = puzzleNumberAt(FROZEN_NOW);

/** Game ids queued in content/daily/ (one <game-id>.json per game). */
export function queuedGameIds(): string[] {
  const dir = fileURLToPath(new URL("../../../content/daily/", import.meta.url));
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -".json".length));
}

export async function catalog(request: APIRequestContext): Promise<DailyCatalog> {
  const res = await request.get(`/cdn/${catalogPath()}`);
  if (!res.ok()) throw new Error(`catalog: HTTP ${res.status()}`);
  return (await res.json()) as DailyCatalog;
}

/** The catalog entry for a game (by id or title), wherever the queue put it. Null when unpublished. */
export async function entryFor(request: APIRequestContext, game: string): Promise<CatalogEntry | null> {
  return (await catalog(request)).entries.find((e) => e.game.id === game || e.title === game) ?? null;
}

/**
 * Serve `gameId`'s published puzzle as today's, so a spec can drive one known
 * game through the host's daily flow no matter where the queue put it.
 */
export async function serveAsToday(page: Page, request: APIRequestContext, gameId: string): Promise<DailyManifest> {
  const entry = await entryFor(request, gameId);
  if (!entry) throw new Error(`${gameId} is not published`);
  const source = (await (await request.get(`/cdn/${manifestPath(entry.puzzleNumber)}`)).json()) as DailyManifest;
  const real = await catalog(request);
  const today = real.entries.find((e) => e.puzzleNumber === TODAY);
  const date = today?.date ?? source.date;
  const manifest: DailyManifest = { ...source, puzzleNumber: TODAY, date };
  // Swap the two catalog slots so the host's view of today stays consistent.
  const entries = real.entries.map((e) => {
    if (e.puzzleNumber === TODAY) return { ...entry, puzzleNumber: TODAY, date };
    if (e.puzzleNumber === entry.puzzleNumber && today) return { ...today, puzzleNumber: e.puzzleNumber, date: e.date };
    return e;
  });
  await page.route(`**/cdn/${manifestPath(TODAY)}`, (route) => route.fulfill({ json: manifest }));
  await page.route(`**/cdn/${catalogPath()}`, (route) => route.fulfill({ json: { ...real, entries } }));
  return manifest;
}
