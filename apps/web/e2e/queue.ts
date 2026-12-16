import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import {
  type CatalogDay,
  catalogPath,
  type DailyCatalog,
  type DailyManifest,
  manifestPath,
  type PuzzleResult,
  puzzleNumberAt,
  type SlotManifest,
  type SlotSummary,
} from "@purrhaps/core";

/** Every spec freezes the clock here: 10am in Seattle on puzzle #1's day. */
export const FROZEN_NOW = new Date("2026-12-16T18:00:00Z");
export const TODAY = puzzleNumberAt(FROZEN_NOW);

/** Day files queued in content/daily/ (one <queued>.json per day of three puzzles). */
export function queuedDayFiles(): string[] {
  const dir = fileURLToPath(new URL("../../../content/daily/", import.meta.url));
  return readdirSync(dir).filter((f) => f.endsWith(".json"));
}

export async function catalog(request: APIRequestContext): Promise<DailyCatalog> {
  const res = await request.get(`/cdn/${catalogPath()}`);
  if (!res.ok()) throw new Error(`catalog: HTTP ${res.status()}`);
  return (await res.json()) as DailyCatalog;
}

export async function manifest(request: APIRequestContext, n: number): Promise<DailyManifest> {
  const res = await request.get(`/cdn/${manifestPath(n)}`);
  if (!res.ok()) throw new Error(`manifest #${n}: HTTP ${res.status()}`);
  return (await res.json()) as DailyManifest;
}

/** The first day (and slot) that schedules a game, by id or title. Null when unpublished. */
export async function findGame(
  request: APIRequestContext,
  game: string,
): Promise<{ day: CatalogDay; slot: SlotSummary } | null> {
  for (const day of (await catalog(request)).days) {
    const slot = day.puzzles.find((p) => p.game.id === game || p.title === game);
    if (slot) return { day, slot };
  }
  return null;
}

/**
 * Serve `game`'s published puzzle as puzzle 1 of today, followed by today's
 * other puzzles, so a spec can drive one known game through the host's daily
 * flow no matter where the queue put it.
 */
export async function serveAsToday(page: Page, request: APIRequestContext, game: string): Promise<SlotManifest> {
  const found = await findGame(request, game);
  if (!found) throw new Error(`${game} is not published`);
  const source = await manifest(request, found.day.puzzleNumber);
  const target = source.puzzles[found.slot.slot - 1]!;
  const today = await manifest(request, TODAY);
  const puzzles = [target, ...today.puzzles.filter((p) => p.game.id !== target.game.id)]
    .slice(0, 3)
    .map((p, i) => ({ ...p, slot: i + 1 }));
  const served: DailyManifest = { ...today, puzzles };
  const real = await catalog(request);
  const days = real.days.map((d) =>
    d.puzzleNumber === TODAY ? { ...d, puzzles: puzzles.map(({ rules: _r, puzzle: _p, ...summary }) => summary) } : d,
  );
  await page.route(`**/cdn/${manifestPath(TODAY)}`, (route) => route.fulfill({ json: served }));
  await page.route(`**/cdn/${catalogPath()}`, (route) => route.fulfill({ json: { ...real, days } }));
  return puzzles[0]!;
}

/** A finished result for one puzzle, to seed localStorage with. */
export function finished(
  puzzleNumber: number,
  slot: number,
  gameId: string,
  extras: Partial<PuzzleResult> = {},
): PuzzleResult {
  return {
    puzzleNumber,
    slot,
    gameId,
    outcome: "won",
    tries: 2,
    maxTries: 6,
    shareBody: "🐾",
    completedAt: "2026-12-16T18:00:00Z",
    ...extras,
  };
}

/** Results storage key for a slot: slot 1 keeps the bare number (see `puzzleKey` in core). */
export function resultKey(puzzleNumber: number, slot: number): string {
  return slot === 1 ? String(puzzleNumber) : `${puzzleNumber}.${slot}`;
}

/** Replace the device's results with these, then reload. */
export async function seedResults(page: Page, results: readonly PuzzleResult[]): Promise<void> {
  const map = Object.fromEntries(results.map((r) => [resultKey(r.puzzleNumber, r.slot ?? 1), r]));
  await page.evaluate((json) => localStorage.setItem("dg:v2:results", json), JSON.stringify(map));
  await page.reload();
}

/** Wait until the game in `slot` of day `n` has saved state, then reload. */
export async function reloadAfterSave(page: Page, n: number, slot = 1): Promise<void> {
  const key = `dg:v2:state:${resultKey(n, slot)}`;
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).not.toBeNull();
  await page.reload();
}
