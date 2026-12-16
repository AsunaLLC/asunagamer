import {
  catalogPath,
  type CatalogDay,
  type DailyCatalog,
  type DailyManifest,
  gameEntryPath,
  type GameRef,
  manifestPath,
  parseCatalog,
  parseManifest,
  parsePlaytestCatalog,
  parsePlaytestManifest,
  type PlaytestCatalog,
  playtestCatalogPath,
  type PlaytestLevel,
  type PlaytestManifest,
  playtestManifestPath,
} from "@purrhaps/core";
import { CDN_BASE_URL } from "./config";

export class PuzzleNotFoundError extends Error {
  override name = "PuzzleNotFoundError";
}

/**
 * Manifests and the catalog are reused for this long without asking the
 * network again, in memory (client-side navigation) and in sessionStorage
 * (full reloads). It matches GitHub Pages' own `max-age=600`.
 */
const FRESH_MS = 10 * 60_000;
/** A reused copy older than this is checked again in the background (see `recheck*`). */
const RECHECK_MS = 30_000;
const SESSION_PREFIX = "purrhaps:cdn:";

interface Loaded<T> {
  value: T;
  /** The response body, to tell whether a recheck found anything new. */
  raw: string;
  /** When it came from the network (epoch ms). */
  at: number;
}

interface Slot {
  promise: Promise<Loaded<unknown>>;
  /** Null while the request is in flight. */
  at: number | null;
}

const memory = new Map<string, Slot>();

interface BootEntry {
  /** When the boot script sent the request (epoch ms). */
  at: number;
  res: Promise<Response>;
}

/**
 * A request the inline boot script (boot.ts) started before the app's JS
 * loaded. Each one is taken at most once, by the first load of its URL,
 * whether or not that load uses it, so a leftover can't resurface later.
 */
function takeBootEntry(url: string): BootEntry | undefined {
  const boot = (window as Window & { __purrhapsBoot?: Record<string, BootEntry> }).__purrhapsBoot;
  const entry = boot?.[url];
  if (entry) delete boot[url];
  return entry && typeof entry.at === "number" && entry.res instanceof Promise ? entry : undefined;
}

function readSession<T>(url: string, parse: (json: unknown) => T): Loaded<T> | null {
  try {
    const stored = window.sessionStorage.getItem(SESSION_PREFIX + url);
    if (!stored) return null;
    const { at, raw } = JSON.parse(stored) as { at: unknown; raw: unknown };
    if (typeof at !== "number" || typeof raw !== "string" || Date.now() - at >= FRESH_MS || at > Date.now()) return null;
    return { value: parse(JSON.parse(raw)), raw, at };
  } catch {
    return null;
  }
}

function writeSession(url: string, loaded: Loaded<unknown>) {
  try {
    window.sessionStorage.setItem(SESSION_PREFIX + url, JSON.stringify({ at: loaded.at, raw: loaded.raw }));
  } catch {
    // Storage full or unavailable: the next page load just asks the network.
  }
}

async function request(url: string, early: BootEntry | undefined): Promise<{ res: Response; at: number }> {
  if (early && Date.now() - early.at < RECHECK_MS) {
    try {
      return { res: await early.res, at: early.at };
    } catch {
      // The early request failed (e.g. offline for a moment): just ask again.
    }
  }
  const at = Date.now();
  return { res: await fetch(url, { cache: "no-cache" }), at };
}

async function fromNetwork<T>(url: string, parse: (json: unknown) => T, notFound: () => Error, early: BootEntry | undefined): Promise<Loaded<T>> {
  const { res, at } = await request(url, early);
  if (res.status === 404) throw notFound();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = await res.text();
  const loaded = { value: parse(JSON.parse(raw)), raw, at };
  writeSession(url, loaded);
  return loaded;
}

/** Fetch and validate CDN JSON, reusing a fresh copy from memory or this tab's session. */
function load<T>(url: string, parse: (json: unknown) => T, notFound: () => Error, fresh = false): Promise<Loaded<T>> {
  const early = takeBootEntry(url);
  const slot = memory.get(url);
  if (!fresh && slot && (slot.at === null || Date.now() - slot.at < FRESH_MS)) return slot.promise as Promise<Loaded<T>>;
  const session = fresh ? null : readSession(url, parse);
  const next: Slot = {
    promise: session ? Promise.resolve(session) : fromNetwork(url, parse, notFound, fresh ? undefined : early),
    at: session?.at ?? null,
  };
  memory.set(url, next);
  next.promise.then(
    (loaded) => {
      if (memory.get(url) === next) next.at = loaded.at;
    },
    () => {
      if (memory.get(url) === next) memory.delete(url);
    },
  );
  return next.promise as Promise<Loaded<T>>;
}

/** Ask the network again if the copy in use is older than RECHECK_MS. Resolves to the new value, or null if unchanged. */
async function recheck<T>(url: string, parse: (json: unknown) => T, notFound: () => Error): Promise<T | null> {
  const slot = memory.get(url);
  if (!slot || slot.at === null || Date.now() - slot.at < RECHECK_MS) return null;
  const before = await slot.promise;
  const after = await load(url, parse, notFound, true);
  return after.raw === before.raw ? null : after.value;
}

function manifestUrl(puzzleNumber: number) {
  return `${CDN_BASE_URL}/${manifestPath(puzzleNumber)}`;
}

function parseManifestFor(puzzleNumber: number) {
  return (json: unknown) => {
    const manifest = parseManifest(json);
    if (manifest.puzzleNumber !== puzzleNumber) throw new Error("Puzzle manifest does not match its number.");
    return manifest;
  };
}

const manifestNotFound = (puzzleNumber: number) => () =>
  new PuzzleNotFoundError(`Puzzle #${puzzleNumber}'s game isn't ready yet.`);

export async function fetchManifest(puzzleNumber: number): Promise<DailyManifest> {
  try {
    return (await load(manifestUrl(puzzleNumber), parseManifestFor(puzzleNumber), manifestNotFound(puzzleNumber))).value;
  } catch (err) {
    if (err instanceof PuzzleNotFoundError) throw err;
    throw new Error(`Could not load puzzle #${puzzleNumber} (${err instanceof Error ? err.message : String(err)}).`);
  }
}

/** The manifest again, if the one `fetchManifest` reused was getting old and has changed since (e.g. a deploy). */
export function recheckManifest(puzzleNumber: number): Promise<DailyManifest | null> {
  return recheck(manifestUrl(puzzleNumber), parseManifestFor(puzzleNumber), manifestNotFound(puzzleNumber)).catch(() => null);
}

const catalogUrl = () => `${CDN_BASE_URL}/${catalogPath()}`;
const catalogNotFound = () => new Error("HTTP 404");

export async function fetchCatalog(): Promise<DailyCatalog> {
  try {
    return (await load(catalogUrl(), parseCatalog, catalogNotFound)).value;
  } catch (err) {
    throw new Error(`Could not load the game catalog (${err instanceof Error ? err.message : String(err)}).`);
  }
}

/** The catalog again, if the one `fetchCatalog` reused was getting old and has changed since. */
export function recheckCatalog(): Promise<DailyCatalog | null> {
  return recheck(catalogUrl(), parseCatalog, catalogNotFound).catch(() => null);
}

export function gameUrl(game: GameRef): string {
  return `${CDN_BASE_URL}/${gameEntryPath(game)}`;
}

const playtestNotFound = () => new PuzzleNotFoundError("No playtest levels are published.");

// Playtest files change with every local rebuild, so these always ask the network.

/** The speedrun's games and levels (`pnpm assemble` writes it from content/playtest/). */
export async function fetchPlaytestCatalog(): Promise<PlaytestCatalog> {
  try {
    return (await load(`${CDN_BASE_URL}/${playtestCatalogPath()}`, parsePlaytestCatalog, playtestNotFound, true)).value;
  } catch (err) {
    if (err instanceof PuzzleNotFoundError) throw err;
    throw new Error(`Could not load the playtest levels (${err instanceof Error ? err.message : String(err)}).`);
  }
}

export async function fetchPlaytestManifest(level: PlaytestLevel): Promise<PlaytestManifest> {
  const parse = (json: unknown) => {
    const manifest = parsePlaytestManifest(json);
    if (manifest.level.id !== level.id || manifest.level.puzzleNumber !== level.puzzleNumber) {
      throw new Error("Level manifest does not match its level.");
    }
    return manifest;
  };
  try {
    return (await load(`${CDN_BASE_URL}/${playtestManifestPath(level.puzzleNumber)}`, parse, playtestNotFound, true)).value;
  } catch (err) {
    throw new Error(`Could not load level "${level.name}" (${err instanceof Error ? err.message : String(err)}).`);
  }
}

const prefetched = new Set<string>();

/**
 * Warm the HTTP cache with a game bundle so its iframe opens without a round
 * trip. Bundle paths are versioned, so Pages' max-age makes the cached copy
 * reusable; a sandboxed frame's navigation reads the same cache entry.
 */
export function prefetchGame(game: GameRef, priority: RequestPriority = "low"): void {
  const url = gameUrl(game);
  if (prefetched.has(url)) return;
  prefetched.add(url);
  fetch(url, { mode: "no-cors", priority }).catch(() => prefetched.delete(url));
}

/**
 * Everything a day needs to open instantly: its manifest and its game
 * bundles. The puzzle about to be played (`slot`) goes first.
 */
export function prefetchPuzzle(day: CatalogDay, priority: RequestPriority = "low", slot = 1): void {
  const next = day.puzzles.find((p) => p.slot === slot);
  if (next) prefetchGame(next.game, priority);
  fetchManifest(day.puzzleNumber).catch(() => {});
  for (const p of day.puzzles) if (p !== next) prefetchGame(p.game, "low");
}
