/**
 * Player results, stats and streaks, kept on the device.
 * Storage is abstracted behind a sync key-value interface so the same code
 * works with localStorage on the web and MMKV (or similar) on mobile.
 */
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
  currentStreak: number;
  maxStreak: number;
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

  all(): PuzzleResult[] {
    const map = this.readJson<Record<string, PuzzleResult>>(this.resultsKey) ?? {};
    return Object.values(map).sort((a, b) => a.puzzleNumber - b.puzzleNumber);
  }

  get(puzzleNumber: number): PuzzleResult | null {
    const map = this.readJson<Record<string, PuzzleResult>>(this.resultsKey) ?? {};
    return map[puzzleNumber] ?? null;
  }

  /** Record a result. The first result for a puzzle wins; later ones are ignored. */
  record(result: PuzzleResult): PuzzleResult {
    const map = this.readJson<Record<string, PuzzleResult>>(this.resultsKey) ?? {};
    const existing = map[result.puzzleNumber];
    if (existing) return existing;
    map[result.puzzleNumber] = result;
    this.store.setItem(this.resultsKey, JSON.stringify(map));
    return result;
  }

  status(puzzleNumber: number): PuzzleStatus {
    const result = this.get(puzzleNumber);
    if (result) return result.outcome;
    return this.loadGameState(puzzleNumber) === null ? "unplayed" : "in-progress";
  }

  loadGameState(puzzleNumber: number): unknown {
    return this.readJson<unknown>(`${this.namespace}:state:${puzzleNumber}`);
  }

  saveGameState(puzzleNumber: number, state: unknown): void {
    this.store.setItem(`${this.namespace}:state:${puzzleNumber}`, JSON.stringify(state));
  }

  /**
   * Puzzle numbers come from the content queue, so (pre-launch) a number can
   * move to a different game. Drop the result and saved state another game
   * left at this number, then remember which game owns it. Call this before
   * reading a puzzle's result or state.
   */
  forgetStale(puzzleNumber: number, gameId: string): void {
    const ownerKey = `${this.namespace}:game:${puzzleNumber}`;
    if (this.store.getItem(ownerKey) === gameId) return;
    const map = this.readJson<Record<string, PuzzleResult>>(this.resultsKey) ?? {};
    const existing = map[puzzleNumber];
    if (existing?.gameId !== gameId) {
      if (existing) {
        delete map[puzzleNumber];
        this.store.setItem(this.resultsKey, JSON.stringify(map));
      }
      this.store.removeItem(`${this.namespace}:state:${puzzleNumber}`);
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
export function computeStats(results: PuzzleResult[], today: number): Stats {
  const byNumber = new Map(results.map((r) => [r.puzzleNumber, r]));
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

  // Longest run of consecutive puzzle numbers that were all won.
  let maxStreak = 0;
  let run = 0;
  let prev: number | null = null;
  for (const r of [...won].sort((a, b) => a.puzzleNumber - b.puzzleNumber)) {
    run = prev !== null && r.puzzleNumber === prev + 1 ? run + 1 : 1;
    maxStreak = Math.max(maxStreak, run);
    prev = r.puzzleNumber;
  }

  // Current streak ends today, or yesterday if today is not finished yet.
  let cursor = byNumber.has(today) ? today : today - 1;
  let currentStreak = 0;
  while (byNumber.get(cursor)?.outcome === "won") {
    currentStreak++;
    cursor--;
  }

  return {
    played: results.length,
    won: won.length,
    winRate: results.length === 0 ? 0 : Math.round((won.length / results.length) * 100),
    currentStreak,
    maxStreak,
    distribution,
    purrfects: tiers.purrfect,
    averageScore: results.length === 0 ? 0 : Math.round(totalScore / results.length),
    tiers,
  };
}

export function buildShareText(opts: {
  siteName: string;
  title: string;
  result: PuzzleResult;
  url?: string;
}): string {
  const { siteName, title, result, url } = opts;
  const lines = [`${siteName} #${result.puzzleNumber} · ${title} · ${formatResultScore(result)}`];
  if (result.shareBody) lines.push("", result.shareBody);
  if (url) lines.push("", url);
  return lines.join("\n");
}
