/**
 * Player results, stats and streaks, kept on the device.
 * Storage is abstracted behind a sync key-value interface so the same code
 * works with localStorage on the web and MMKV (or similar) on mobile.
 */
export type Outcome = "won" | "lost";

export interface PuzzleResult {
  puzzleNumber: number;
  gameId: string;
  outcome: Outcome;
  /** Number of tries used. */
  tries: number;
  maxTries: number;
  /** Game-provided spoiler-free share body (e.g. an emoji grid). */
  shareBody: string;
  completedAt: string;
}

export interface Stats {
  played: number;
  won: number;
  /** 0–100, rounded. */
  winRate: number;
  currentStreak: number;
  maxStreak: number;
  /** Wins keyed by number of tries used. */
  distribution: Record<number, number>;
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
}

/** Compute stats as of puzzle `today` (the player's current puzzle number). */
export function computeStats(results: PuzzleResult[], today: number): Stats {
  const byNumber = new Map(results.map((r) => [r.puzzleNumber, r]));
  const won = results.filter((r) => r.outcome === "won");

  const distribution: Record<number, number> = {};
  for (const r of won) distribution[r.tries] = (distribution[r.tries] ?? 0) + 1;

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
  };
}

export function buildShareText(opts: {
  siteName: string;
  title: string;
  result: PuzzleResult;
  url?: string;
}): string {
  const { siteName, title, result, url } = opts;
  const score = result.outcome === "won" ? String(result.tries) : "X";
  const lines = [`${siteName} #${result.puzzleNumber} · ${title} ${score}/${result.maxTries}`];
  if (result.shareBody) lines.push("", result.shareBody);
  if (url) lines.push("", url);
  return lines.join("\n");
}
