import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import {
  type CatalogDay,
  catalogPath,
  dayFileName,
  FIRST_PUZZLES,
  type DailyCatalog,
  type DailyManifest,
  manifestPath,
  type PuzzleResult,
  puzzleNumberAt,
  type SlotManifest,
  type SlotSummary,
} from "@purrhaps/core";

/** Every spec freezes the clock here: 5pm in Seattle on puzzle #1's day (after PROGRESS_RESET_AT). */
export const FROZEN_NOW = new Date("2026-12-25T01:00:00Z");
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

/**
 * A game's launch puzzle (the one keyed by its bare game id), wherever the
 * queue now places it, else the first day that schedules the game; by id or
 * title. Specs are written against that puzzle. Null when unpublished.
 */
export async function findGame(
  request: APIRequestContext,
  game: string,
): Promise<{ day: CatalogDay; slot: SlotSummary } | null> {
  const found = (await catalog(request)).days.flatMap((day) =>
    day.puzzles.filter((p) => p.game.id === game || p.title === game).map((slot) => ({ day, slot })),
  );
  return found.find((f) => f.slot.puzzleId === f.slot.game.id) ?? found[0] ?? null;
}

/**
 * A game's launch puzzle (the one specs are written against) when it was
 * retired from the queue: `published`, one of the game's queued puzzles,
 * carrying the launch payload and id instead. Otherwise `published` itself.
 */
function retiredLaunch(published: SlotManifest): SlotManifest {
  const game = published.game.id;
  const launch = FIRST_PUZZLES[game];
  if (published.puzzleId === game || !launch) return published;
  const file = fileURLToPath(new URL(`../../../content/retired/${dayFileName(launch)}`, import.meta.url));
  if (!existsSync(file)) return published;
  const day = JSON.parse(readFileSync(file, "utf8")) as { puzzles: { game: string; tagline?: string; puzzle: unknown }[] };
  const slot = day.puzzles.find((p) => p.game === game);
  if (!slot) return published;
  const { tagline: _t, ...rest } = published;
  return { ...rest, ...(slot.tagline ? { tagline: slot.tagline } : {}), puzzleId: game, puzzle: slot.puzzle };
}

/**
 * Serve `game`'s published puzzle as puzzle 1 of today, followed by today's
 * other puzzles, so a spec can drive one known game through the host's daily
 * flow no matter where the queue put it. Pass `puzzle` to serve a made-up
 * payload in its place (to test rules no published puzzle uses yet).
 */
export async function serveAsToday(page: Page, request: APIRequestContext, game: string, slot = 1, puzzle?: unknown): Promise<SlotManifest> {
  return (await serveDayAsToday(page, request, game, slot, puzzle))[slot - 1]!;
}

/** Serve today with `game` in `slot` (the rest of today's puzzles around it); returns the day's three puzzles. */
export async function serveDayAsToday(page: Page, request: APIRequestContext, game: string, slot = 1, puzzle?: unknown): Promise<SlotManifest[]> {
  const found = await findGame(request, game);
  if (!found) throw new Error(`${game} is not published`);
  const source = await manifest(request, found.day.puzzleNumber);
  const launch = retiredLaunch(source.puzzles[found.slot.slot - 1]!);
  const target = puzzle === undefined ? launch : { ...launch, puzzle };
  const today = await manifest(request, TODAY);
  const others = today.puzzles.filter((p) => p.game.id !== target.game.id).slice(0, 2);
  others.splice(slot - 1, 0, target);
  const puzzles = others.slice(0, 3).map((p, i) => ({ ...p, slot: i + 1 }));
  const served: DailyManifest = { ...today, puzzles };
  const real = await catalog(request);
  const days = real.days.map((d) =>
    d.puzzleNumber === TODAY ? { ...d, puzzles: puzzles.map(({ rules: _r, puzzle: _p, ...summary }) => summary) } : d,
  );
  // The app reuses manifests from sessionStorage for 10 minutes; a test that re-serves
  // today in the same tab must not get the copy it was served before.
  await page.addInitScript(() => {
    if (window !== window.top) return; // game frames are sandboxed: no storage at all
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("purrhaps:cdn:")) sessionStorage.removeItem(key);
  });
  await page.route(`**/cdn/${manifestPath(TODAY)}`, (route) => route.fulfill({ json: served }));
  await page.route(`**/cdn/${catalogPath()}`, (route) => route.fulfill({ json: { ...real, days } }));
  return puzzles;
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
    completedAt: "2026-12-25T01:00:00Z",
    ...extras,
  };
}

/** Replace the device's results with these, then reload. Results are kept by puzzle id (see `ResultStore`). */
export async function seedResults(page: Page, results: readonly PuzzleResult[]): Promise<void> {
  const map = Object.fromEntries(results.map((r) => [r.puzzleId ?? r.gameId, r]));
  await page.evaluate((json) => localStorage.setItem("dg:v3:results", json), JSON.stringify(map));
  await page.reload();
}

/** Wait until the puzzle has a saved board, then reload. */
export async function reloadAfterSave(page: Page, puzzleId: string): Promise<void> {
  const key = `dg:v3:state:${puzzleId}`;
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).not.toBeNull();
  await page.reload();
}
