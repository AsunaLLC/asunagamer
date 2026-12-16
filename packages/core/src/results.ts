/**
 * Player results, stats and streaks, kept on the device.
 * Storage is abstracted behind a sync key-value interface so the same code
 * works with localStorage on the web and MMKV (or similar) on mobile.
 */
import { PUZZLES_PER_DAY } from "./queue";

export type Outcome = "won" | "lost";

export type ScoreTier = "purrfect" | "great" | "good" | "cleared" | "missed";

/** Cross-game performance tiers ordered from best to missed. */
export const SCORE_TIERS: readonly ScoreTier[] = [
  "purrfect",
  "great",
  "good",
  "cleared",
  "missed",
] as const;

export interface PuzzleResult {
  puzzleNumber: number;
  /** Which of the day's puzzles (1..PUZZLES_PER_DAY). Absent on results saved before days had three: slot 1. */
  slot?: number;
  gameId: string;
  outcome: Outcome;
  /** Number of tries used. */
  tries: number;
  maxTries: number;
  /** Game-provided spoiler-free share body (e.g. an emoji grid). */
  shareBody: string;
  /** Game-defined cat-themed result headline, if provided. */
  scoreLabel?: string;
  /** Normalized integer score 0..100 for cross-game tiers and stats. */
  score?: number;
  /** True when the player achieved the game's top ("Purrfect") result. */
  perfect?: boolean;
  completedAt: string;
}

export interface Stats {
  played: number;
  won: number;
  /** 0–100, rounded. */
  winRate: number;
  /** Consecutive days, ending today (or yesterday), with all of the day's puzzles finished. */
  currentStreak: number;
  maxStreak: number;
  /** Days with all of their puzzles finished. */
  daysCompleted: number;
  /** Wins keyed by number of tries used (kept for legacy compatibility). */
  distribution: Record<number, number>;
  /** Number of puzzles finished in the Purrfect tier. */
  purrfects: number;
  /** Average normalized score (0–100, rounded) across played puzzles. */
  averageScore: number;
  /** Counts of played puzzles by cross-game score tier. */
  tiers: Record<ScoreTier, number>;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** In-memory store, for tests and when localStorage is unavailable. */
export class MemoryStore implements KeyValueStore {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

/** Where a player stands on one puzzle. */
export type PuzzleStatus = "unplayed" | "in-progress" | "won" | "lost";

/** The slot a stored result belongs to. Results saved before days had three puzzles are slot 1. */
export function slotOf(result: Pick<PuzzleResult, "slot">): number {
  return result.slot ?? 1;
}

/**
 * Storage key for one puzzle of a day. Slot 1 keeps the bare puzzle number,
 * the key every result used before days had three puzzles, so existing
 * results and saved games carry over untouched.
 */
export function puzzleKey(puzzleNumber: number, slot: number): string {
  return slot === 1 ? String(puzzleNumber) : `${puzzleNumber}.${slot}`;
}

export class ResultStore {
  constructor(
    private readonly store: KeyValueStore,
    // v2: puzzle numbering moved to Seattle days with a new epoch; v1 data is ignored.
    private readonly namespace = "dg:v2",
  ) {}

  private readJson<T>(key: string): T | null {
    const raw = this.store.getItem(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  private get resultsKey() {
    return `${this.namespace}:results`;
  }

  private readResults(): Record<string, PuzzleResult> {
    return this.readJson<Record<string, PuzzleResult>>(this.resultsKey) ?? {};
  }

  private stateKey(puzzleNumber: number, slot: number) {
    return `${this.namespace}:state:${puzzleKey(puzzleNumber, slot)}`;
  }

  all(): PuzzleResult[] {
    return Object.values(this.readResults()).sort((a, b) => a.puzzleNumber - b.puzzleNumber || slotOf(a) - slotOf(b));
  }

  get(puzzleNumber: number, slot: number): PuzzleResult | null {
    return this.readResults()[puzzleKey(puzzleNumber, slot)] ?? null;
  }

  /** A day's results by slot (index 0 is slot 1); null where unfinished. */
  day(puzzleNumber: number, slots: number = PUZZLES_PER_DAY): (PuzzleResult | null)[] {
    const map = this.readResults();
    return Array.from({ length: slots }, (_, i) => map[puzzleKey(puzzleNumber, i + 1)] ?? null);
  }

  /** Record a result. The first result for a puzzle wins; later ones are ignored. */
  record(result: PuzzleResult): PuzzleResult {
    const map = this.readResults();
    const key = puzzleKey(result.puzzleNumber, slotOf(result));
    const existing = map[key];
    if (existing) return existing;
    map[key] = result;
    this.store.setItem(this.resultsKey, JSON.stringify(map));
    return result;
  }

  status(puzzleNumber: number, slot: number): PuzzleStatus {
    const result = this.get(puzzleNumber, slot);
    if (result) return result.outcome;
    return this.loadGameState(puzzleNumber, slot) === null ? "unplayed" : "in-progress";
  }

  loadGameState(puzzleNumber: number, slot: number): unknown {
    return this.readJson<unknown>(this.stateKey(puzzleNumber, slot));
  }

  saveGameState(puzzleNumber: number, slot: number, state: unknown): void {
    this.store.setItem(this.stateKey(puzzleNumber, slot), JSON.stringify(state));
  }

  /**
   * Puzzle numbers come from the content queue, so (pre-launch) a puzzle can
   * move to a different game. Drop the result and saved state another game
   * left in this slot, then remember which game owns it. Call this before
   * reading a puzzle's result or state.
   */
  forgetStale(puzzleNumber: number, slot: number, gameId: string): void {
    const key = puzzleKey(puzzleNumber, slot);
    const ownerKey = `${this.namespace}:game:${key}`;
    if (this.store.getItem(ownerKey) === gameId) return;
    const map = this.readResults();
    const existing = map[key];
    if (existing?.gameId !== gameId) {
      if (existing) {
        delete map[key];
        this.store.setItem(this.resultsKey, JSON.stringify(map));
      }
      this.store.removeItem(this.stateKey(puzzleNumber, slot));
    }
    this.store.setItem(ownerKey, gameId);
  }
}

/** Human-readable result headline: game's `scoreLabel`, or legacy `tries/maxTries`. */
export function formatResultScore(
  result: Pick<PuzzleResult, "outcome" | "tries" | "maxTries" | "scoreLabel">,
): string {
  const label = result.scoreLabel?.trim();
  if (label) return label;
  return `${result.outcome === "won" ? result.tries : "X"}/${result.maxTries}`;
}

/** Normalized integer score in 0..100, using a deterministic fallback for legacy results. */
export function normalizedScore(
  result: Pick<PuzzleResult, "outcome" | "tries" | "maxTries" | "score">,
): number {
  if (typeof result.score === "number" && Number.isFinite(result.score)) {
    return Math.max(0, Math.min(100, Math.round(result.score)));
  }
  if (result.outcome === "lost") return 0;
  if (result.maxTries <= 1 || result.tries <= 1) return 100;
  const raw = Math.round(40 + (60 * (result.maxTries - result.tries)) / (result.maxTries - 1));
  return Math.max(0, Math.min(100, raw));
}

/** Map a puzzle result to its cross-game score tier. */
export function scoreTier(
  result: Pick<PuzzleResult, "outcome" | "tries" | "maxTries" | "score" | "perfect">,
): ScoreTier {
  if (result.outcome === "lost") return "missed";
  const score = normalizedScore(result);
  if (result.perfect === true || score >= 100) return "purrfect";
  if (score >= 80) return "great";
  if (score >= 60) return "good";
  return "cleared";
}

/** Compute stats as of puzzle `today` (the player's current puzzle number). */
export function computeStats(results: PuzzleResult[], today: number, puzzlesPerDay: number = PUZZLES_PER_DAY): Stats {
  const won = results.filter((r) => r.outcome === "won");

  const distribution: Record<number, number> = {};
  for (const r of won) distribution[r.tries] = (distribution[r.tries] ?? 0) + 1;

  const tiers: Record<ScoreTier, number> = {
    purrfect: 0,
    great: 0,
    good: 0,
    cleared: 0,
    missed: 0,
  };
  let totalScore = 0;
  for (const r of results) {
    tiers[scoreTier(r)]++;
    totalScore += normalizedScore(r);
  }

  // A day counts toward the streak once all of its puzzles are finished, won or lost.
  const finished = new Map<number, Set<number>>();
  for (const r of results) {
    const slots = finished.get(r.puzzleNumber) ?? new Set<number>();
    slots.add(slotOf(r));
    finished.set(r.puzzleNumber, slots);
  }
  const complete = new Set(
    [...finished].filter(([, slots]) => slots.size >= puzzlesPerDay).map(([n]) => n),
  );

  // Longest run of consecutive completed days.
  let maxStreak = 0;
  let run = 0;
  let prev: number | null = null;
  for (const n of [...complete].sort((a, b) => a - b)) {
    run = prev !== null && n === prev + 1 ? run + 1 : 1;
    maxStreak = Math.max(maxStreak, run);
    prev = n;
  }

  // Current streak ends today, or yesterday if today is not finished yet.
  let cursor = complete.has(today) ? today : today - 1;
  let currentStreak = 0;
  while (complete.has(cursor)) {
    currentStreak++;
    cursor--;
  }

  return {
    played: results.length,
    won: won.length,
    winRate: results.length === 0 ? 0 : Math.round((won.length / results.length) * 100),
    currentStreak,
    maxStreak,
    daysCompleted: complete.size,
    distribution,
    purrfects: tiers.purrfect,
    averageScore: results.length === 0 ? 0 : Math.round(totalScore / results.length),
    tiers,
  };
}

export interface DayShareEntry {
  title: string;
  result: PuzzleResult;
}

/** One combined, spoiler-free share card for a whole day: every puzzle's headline and share body. */
export function buildDayShareText(opts: {
  siteName: string;
  puzzleNumber: number;
  entries: readonly DayShareEntry[];
  url?: string;
}): string {
  const { siteName, puzzleNumber, entries, url } = opts;
  const won = entries.filter((e) => e.result.outcome === "won").length;
  const lines = [`${siteName} #${puzzleNumber} · ${won}/${entries.length} beaten`];
  entries.forEach(({ title, result }, i) => {
    lines.push("", `${i + 1}. ${title} · ${formatResultScore(result)}`);
    if (result.shareBody) lines.push(result.shareBody);
  });
  if (url) lines.push("", url);
  return lines.join("\n");
}
