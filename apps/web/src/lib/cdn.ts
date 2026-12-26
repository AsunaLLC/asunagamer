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
  type LevelCatalog,
  levelCatalogPath,
  type LevelManifest,
  levelManifestPath,
  parseLevelCatalog,
  parseLevelManifest,
} from "@purrhaps/core";
import { CDN_BASE_URL, PREMIUM_ENABLED } from "./config";
import { currentPuzzleNumber } from "./day";
import { fetchBackupDay } from "./backupDay";
import { readSavedDay } from "./savedDays";
import { accessToken } from "./supabase";

export class PuzzleNotFoundError extends Error {
  override name = "PuzzleNotFoundError";
}

/** The server says this day or level needs Premium (apps/web/edge/lock.ts). */
export class PremiumRequiredError extends Error {
  override name = "PremiumRequiredError";
  /** Refused for want of a sign-in, so signing in may be enough. */
  constructor(readonly signedOut: boolean) {
    super("This needs Purrhaps Premium.");
  }
}

/** Past days and levels may be locked: those requests say who is asking. Today never needs it. */
type Audience = "everyone" | "premium";

/**
 * Manifests and the catalog are reused for this long without asking the
 * network again, in memory (client-side navigation) and in sessionStorage
 * (full reloads). It matches the static server's `max-age=600`.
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

async function get(url: string, audience: Audience): Promise<Response> {
  const token = audience === "premium" ? await accessToken() : null;
  return fetch(url, { cache: "no-cache", ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}) });
}

async function request(url: string, early: BootEntry | undefined, audience: Audience): Promise<{ res: Response; at: number }> {
  let at = Date.now();
  let res: Response | null = null;
  if (early && at - early.at < RECHECK_MS) {
    // A failed early request (e.g. offline for a moment) is just asked again.
    res = await early.res.catch(() => null);
    if (res) at = early.at;
  }
  res ??= await get(url, audience);
  // This device's clock is behind the server's: what it calls today is already a past day.
  if (res.status === 401 && audience === "everyone" && PREMIUM_ENABLED) res = await get(url, "premium");
  return { res, at };
}

const lockDown = (audience: Audience) =>
  new Error(`${audience === "premium" ? "the Premium check" : "our server"} isn't answering, try again later`);

async function fromNetwork<T>(url: string, parse: (json: unknown) => T, notFound: () => Error, early: BootEntry | undefined, audience: Audience): Promise<Loaded<T>> {
  const { res, at } = await request(url, early, audience);
  if (res.status === 401 || res.status === 403) throw new PremiumRequiredError(res.status === 401);
  // With the lock on, only its own (JSON) 404 means "no such puzzle". Any other failure is the lock being down.
  const answered = !PREMIUM_ENABLED || url.endsWith("/catalog.json") || res.headers.get("Content-Type")?.includes("json");
  if (res.status === 404 && answered) throw notFound();
  if (!answered || res.status === 503) throw lockDown(audience);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = await res.text();
  // The lock is down, and this is the placeholder Cloudflare serves in its place (scripts/assemble-cdn.ts).
  if (PREMIUM_ENABLED && /^\s*\{\s*"error"/.test(raw)) throw lockDown(audience);
  const loaded = { value: parse(JSON.parse(raw)), raw, at };
  writeSession(url, loaded);
  return loaded;
}

/** Fetch and validate CDN JSON, reusing a fresh copy from memory or this tab's session. */
function load<T>(url: string, parse: (json: unknown) => T, notFound: () => Error, { fresh = false, audience = "everyone" as Audience } = {}): Promise<Loaded<T>> {
  const early = takeBootEntry(url);
  const slot = memory.get(url);
  if (!fresh && slot && (slot.at === null || Date.now() - slot.at < FRESH_MS)) return slot.promise as Promise<Loaded<T>>;
  const session = fresh ? null : readSession(url, parse);
  // Not needed after all: an unread, uncacheable response would hold its connection open.
  if (early && (session || fresh)) early.res.then((res) => res.body?.cancel()).catch(() => {});
  const next: Slot = {
    promise: session ? Promise.resolve(session) : fromNetwork(url, parse, notFound, fresh ? undefined : early, audience),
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
async function recheck<T>(url: string, parse: (json: unknown) => T, notFound: () => Error, audience: Audience = "everyone"): Promise<T | null> {
  const slot = memory.get(url);
  if (!slot || slot.at === null || Date.now() - slot.at < RECHECK_MS) return null;
  const before = await slot.promise;
  const after = await load(url, parse, notFound, { fresh: true, audience });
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

const dayAudience = (puzzleNumber: number): Audience =>
  PREMIUM_ENABLED && puzzleNumber !== currentPuzzleNumber() ? "premium" : "everyone";

/** A day's manifest: this device's own copy of a past day it has opened, else the server's. */
export async function fetchManifest(puzzleNumber: number): Promise<DailyManifest> {
  const audience = dayAudience(puzzleNumber);
  if (audience === "premium" && puzzleNumber < currentPuzzleNumber()) {
    const saved = await readSavedDay(puzzleNumber, fetchCatalog);
    if (saved) return saved;
  }
  try {
    return (await load(manifestUrl(puzzleNumber), parseManifestFor(puzzleNumber), manifestNotFound(puzzleNumber), { audience })).value;
  } catch (err) {
    // Today is free, so it never waits for the server that guards the rest.
    if (PREMIUM_ENABLED && audience === "everyone" && !(err instanceof PuzzleNotFoundError)) {
      try {
        // Refused: the day is over and this device's clock is behind. Only its own copy will do.
        if (err instanceof PremiumRequiredError) throw err;
        return parseManifestFor(puzzleNumber)(await fetchBackupDay(puzzleNumber));
      } catch (backup) {
        console.warn(backup);
        const saved = await readSavedDay(puzzleNumber, fetchCatalog);
        if (saved) return saved;
      }
    }
    if (err instanceof PuzzleNotFoundError || err instanceof PremiumRequiredError) throw err;
    throw new Error(`Could not load puzzle #${puzzleNumber} (${err instanceof Error ? err.message : String(err)}).`);
  }
}

/** The manifest again, if the one `fetchManifest` reused was getting old and has changed since (e.g. a deploy). */
export function recheckManifest(puzzleNumber: number): Promise<DailyManifest | null> {
  return recheck(manifestUrl(puzzleNumber), parseManifestFor(puzzleNumber), manifestNotFound(puzzleNumber), dayAudience(puzzleNumber)).catch(() => null);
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

const levelsNotFound = () => new PuzzleNotFoundError("No levels are published.");

/** Every game's levels, for the random spin (`pnpm assemble` writes it from content/levels/). */
export async function fetchLevelCatalog(): Promise<LevelCatalog> {
  try {
    return (await load(`${CDN_BASE_URL}/${levelCatalogPath()}`, parseLevelCatalog, levelsNotFound)).value;
  } catch (err) {
    if (err instanceof PuzzleNotFoundError) throw err;
    throw new Error(`Could not load the levels (${err instanceof Error ? err.message : String(err)}).`);
  }
}

export async function fetchLevelManifest(game: string, level: string): Promise<LevelManifest> {
  const parse = (json: unknown) => {
    const manifest = parseLevelManifest(json);
    if (manifest.level.id !== level || manifest.puzzle.game.id !== game) throw new Error("Level manifest does not match its level.");
    return manifest;
  };
  try {
    return (await load(`${CDN_BASE_URL}/${levelManifestPath(game, level)}`, parse, () => new PuzzleNotFoundError("That level doesn't exist."), {
      audience: PREMIUM_ENABLED ? "premium" : "everyone",
    })).value;
  } catch (err) {
    if (err instanceof PuzzleNotFoundError || err instanceof PremiumRequiredError) throw err;
    throw new Error(`Could not load that level (${err instanceof Error ? err.message : String(err)}).`);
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
 * bundles. The puzzle about to be played (`slot`) goes first. With
 * `whole: false` (a row merely on screen) only that puzzle's bundle: the
 * day's other two load once the card is touched, or on the play page.
 */
export function prefetchPuzzle(day: CatalogDay, priority: RequestPriority = "low", slot = 1, whole = true): void {
  const next = day.puzzles.find((p) => p.slot === slot);
  if (next) prefetchGame(next.game, priority);
  // A locked day costs the server an account check: ask only for the one being tapped, not every row on screen.
  if (priority === "high" || dayAudience(day.puzzleNumber) === "everyone") fetchManifest(day.puzzleNumber).catch(() => {});
  if (whole) for (const p of day.puzzles) if (p !== next) prefetchGame(p.game, "low");
}
