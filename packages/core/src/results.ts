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
  /** Title at play time; older results only stored the ID. */
  gameTitle?: string;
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
  /** Only needed to discover legacy day-keyed boards during migration. */
  readonly length?: number;
  key?(index: number): string | null;
}

/** In-memory store, for tests and when localStorage is unavailable. */
export class MemoryStore implements KeyValueStore {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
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

function validGameId(id: unknown): id is string {
  return typeof id === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
}

export function isPuzzleResult(value: unknown): value is PuzzleResult {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  return validGameId(r.gameId) && typeof r.puzzleNumber === "number" && Number.isSafeInteger(r.puzzleNumber)
    && r.puzzleNumber > 0 && (r.outcome === "won" || r.outcome === "lost")
    && typeof r.maxTries === "number" && Number.isInteger(r.maxTries) && r.maxTries <= 100
    && typeof r.tries === "number" && Number.isInteger(r.tries) && r.tries > 0 && r.tries <= r.maxTries
    && typeof r.shareBody === "string" && r.shareBody.length <= 600
    && (r.gameTitle === undefined || (typeof r.gameTitle === "string" && !!r.gameTitle.trim()))
    && (r.scoreLabel === undefined || (typeof r.scoreLabel === "string" && r.scoreLabel.length <= 80))
    && (r.score === undefined || (typeof r.score === "number" && Number.isInteger(r.score) && r.score >= 0 && r.score <= 100))
    && (r.perfect === undefined || typeof r.perfect === "boolean")
    && typeof r.completedAt === "string" && Number.isFinite(Date.parse(r.completedAt));
}

export class ResultStore {
  private readonly legacyBoards = new Map<string, string>();

  constructor(
    private readonly store: KeyValueStore,
    private readonly namespace = "dg:v3",
  ) {
    if (namespace !== "dg:v3") return;
    const owners = new Map(this.readResults("dg:v2:results").map((r) => [r.puzzleNumber, r.gameId]));
    // A bare legacy day number isn't enough to identify a game after a reshuffle.
    for (let i = 0; i < (store.length ?? 0); i++) {
      const key = store.key?.(i);
      const day = key?.match(/^dg:v2:state:(\d+)$/)?.[1];
      if (!day || !key) continue;
      const owner = store.getItem(`dg:v2:game:${day}`) ?? owners.get(Number(day));
      if (validGameId(owner)) this.legacyBoards.set(owner, key);
    }
  }

  private readJson(key: string): unknown {
    const raw = this.store.getItem(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  private get resultsKey() {
    return `${this.namespace}:results`;
  }

  private readResults(key: string): PuzzleResult[] {
    const data = this.readJson(key);
    return data && typeof data === "object" ? Object.values(data).filter(isPuzzleResult) : [];
  }

  private resultsByGame() {
    // Migrate on read; the first subsequent write snapshots all valid results under game IDs.
    const legacy = this.namespace === "dg:v3" ? this.readResults("dg:v2:results") : [];
    const current = this.readResults(this.resultsKey);
    return new Map([...legacy, ...current].map((r) => [r.gameId, r]));
  }

  private writeResults(results: Map<string, PuzzleResult>) {
    this.store.setItem(this.resultsKey, JSON.stringify(Object.fromEntries(results)));
  }

  all(): PuzzleResult[] {
    return [...this.resultsByGame().values()].sort((a, b) => a.puzzleNumber - b.puzzleNumber);
  }

  get(gameId: string): PuzzleResult | null {
    return this.resultsByGame().get(gameId) ?? null;
  }

  /** A game runs once. Reopening its finished board must not replace the result. */
  record(result: PuzzleResult): PuzzleResult {
    const map = this.resultsByGame();
    const existing = map.get(result.gameId);
    if (existing) return existing;
    map.set(result.gameId, result);
    this.writeResults(map);
    return result;
  }

  /** Merge a validated backup in one write. Never displace a result or a live board. */
  importMissing(results: PuzzleResult[]): number {
    const map = this.resultsByGame();
    let added = 0;
    for (const result of results) {
      if (map.has(result.gameId) || this.loadGameState(result.gameId) !== null) continue;
      map.set(result.gameId, result);
      added++;
    }
    if (added) this.writeResults(map);
    return added;
  }

  status(gameId: string): PuzzleStatus {
    const result = this.get(gameId);
    if (result) return result.outcome;
    return this.loadGameState(gameId) === null ? "unplayed" : "in-progress";
  }

  loadGameState(gameId: string): unknown {
    const key = `${this.namespace}:state:${gameId}`;
    const legacy = this.legacyBoards.get(gameId);
    return this.readJson(legacy && this.store.getItem(key) === null ? legacy : key);
  }

  saveGameState(gameId: string, state: unknown): void {
    this.store.setItem(`${this.namespace}:state:${gameId}`, JSON.stringify(state));
  }

  /** Forget stale day assignments, never the progress belonging to the old game. */
  forgetStale(schedule: ReadonlyMap<number, string>): PuzzleResult[] {
    const results = this.resultsByGame();
    const scheduled: PuzzleResult[] = [];
    for (const [puzzleNumber, gameId] of schedule) {
      const result = results.get(gameId);
      if (result) scheduled.push({ ...result, puzzleNumber });
    }
    return scheduled;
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
