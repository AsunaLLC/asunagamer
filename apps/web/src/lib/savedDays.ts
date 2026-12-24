import { type DailyCatalog, type DailyManifest, manifestPath, parseManifest } from "@purrhaps/core";

/**
 * Days this device has opened, kept so the player can reopen them later. Past
 * days are Premium and the server can't take the browser's word that a day was
 * started here, so the browser keeps its own copy from when it could open it.
 *
 * Copies live in Cache Storage, not localStorage: a year of days is a few
 * megabytes. Everything here is best effort; without a copy the server decides.
 */
const CACHE = "purrhaps-days";
const keyOf = (puzzleNumber: number) => `/saved/${manifestPath(puzzleNumber)}`;

async function open(): Promise<Cache | null> {
  try {
    return typeof caches === "undefined" ? null : await caches.open(CACHE);
  } catch {
    return null; // Storage blocked.
  }
}

export async function saveDay(manifest: DailyManifest): Promise<void> {
  try {
    await (await open())?.put(keyOf(manifest.puzzleNumber), Response.json(manifest));
  } catch {
    // Storage full: the day just isn't kept.
  }
}

/** This device's copy of a day, brought up to date with the catalog, or null. */
export async function readSavedDay(puzzleNumber: number, catalog: () => Promise<DailyCatalog>): Promise<DailyManifest | null> {
  try {
    const saved = await (await open())?.match(keyOf(puzzleNumber));
    if (!saved) return null;
    return refreshSavedDay(parseManifest(await saved.json()), await catalog());
  } catch {
    return null;
  }
}

/**
 * Point a saved day at the game versions the site serves now: a deploy drops
 * the bundles the copy named. A day the catalog doesn't list stays as saved.
 * Null if the queue has since put other puzzles on that day.
 */
export function refreshSavedDay(saved: DailyManifest, catalog: DailyCatalog): DailyManifest | null {
  const day = catalog.days.find((d) => d.puzzleNumber === saved.puzzleNumber);
  if (!day) return saved;
  const puzzles = [];
  for (const [i, puzzle] of saved.puzzles.entries()) {
    const now = day.puzzles[i];
    if (now?.puzzleId !== puzzle.puzzleId) return null;
    puzzles.push({ ...now, rules: puzzle.rules, puzzle: puzzle.puzzle });
  }
  return { ...saved, puzzles };
}
