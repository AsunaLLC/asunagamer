/**
 * Player results, stats and streaks, kept on the device.
 * Storage is abstracted behind a sync key-value interface so the same code
 * works with localStorage on the web and MMKV (or similar) on mobile.
 */
import { PUZZLES_PER_DAY } from "./queue";

export { makePuzzleId } from "./queue";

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

/** Each tier's name, shown beside its colour wherever a result is. */
export const TIER_LABELS: Record<ScoreTier, string> = {
  purrfect: "Purrfect",
  great: "Great",
  good: "Good",
  cleared: "Cleared",
  missed: "Knocked off",
};

export interface PuzzleResult {
  /** The day it was played on (the queue may renumber days pre-launch; see `ResultStore.forgetStale`). */
  puzzleNumber: number;
  /** Which of the day's puzzles (1..PUZZLES_PER_DAY). Absent on results saved before days had three: slot 1. */
  slot?: number;
  gameId: string;
  /**
   * Which puzzle this is, stable across queue changes (`SlotSummary.puzzleId`).
   * Absent means the game's first puzzle, whose id is the game id: every
   * result saved before games could return.
   */
  puzzleId?: string;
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

const GAME_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** A returning game's puzzle: `<game-id>@<queued UTC time>`. */
const PUZZLE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:@\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)?$/;

function validGameId(id: unknown): id is string {
  return typeof id === "string" && GAME_ID.test(id);
}

export function isPuzzleId(id: unknown): id is string {
  return typeof id === "string" && id.length <= 96 && PUZZLE_ID.test(id);
}

/** The puzzle a stored result belongs to. */
export function puzzleIdOf(result: Pick<PuzzleResult, "gameId" | "puzzleId">): string {
  return result.puzzleId ?? result.gameId;
}

/** The slot a stored result belongs to. Results saved before days had three puzzles are slot 1. */
export function slotOf(result: Pick<PuzzleResult, "slot">): number {
  return result.slot ?? 1;
}

/** Storage key for one puzzle of a day, for data kept per day and slot (feedback). Slot 1 is the bare number. */
export function puzzleKey(puzzleNumber: number, slot: number): string {
  return slot === 1 ? String(puzzleNumber) : `${puzzleNumber}.${slot}`;
}

export function isPuzzleResult(value: unknown): value is PuzzleResult {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  return validGameId(r.gameId) && typeof r.puzzleNumber === "number" && Number.isSafeInteger(r.puzzleNumber)
    && r.puzzleNumber > 0 && (r.outcome === "won" || r.outcome === "lost")
    && (r.slot === undefined || (typeof r.slot === "number" && Number.isInteger(r.slot) && r.slot >= 1 && r.slot <= PUZZLES_PER_DAY))
    && (r.puzzleId === undefined || (isPuzzleId(r.puzzleId) && r.puzzleId.split("@")[0] === r.gameId))
    && typeof r.maxTries === "number" && Number.isInteger(r.maxTries) && r.maxTries <= 100
    && typeof r.tries === "number" && Number.isInteger(r.tries) && r.tries > 0 && r.tries <= r.maxTries
    && typeof r.shareBody === "string" && r.shareBody.length <= 600
    && (r.gameTitle === undefined || (typeof r.gameTitle === "string" && !!r.gameTitle.trim()))
    && (r.scoreLabel === undefined || (typeof r.scoreLabel === "string" && r.scoreLabel.length <= 80))
    && (r.score === undefined || (typeof r.score === "number" && Number.isInteger(r.score) && r.score >= 0 && r.score <= 100))
    && (r.perfect === undefined || typeof r.perfect === "boolean")
    && typeof r.completedAt === "string" && Number.isFinite(Date.parse(r.completedAt));
}

/** Where a puzzle sits in the current queue. */
export interface ScheduledPuzzle {
  puzzleNumber: number;
  slot: number;
  puzzleId: string;
}

/**
 * Results and saved boards, keyed by puzzle id so they survive queue changes.
 * Reads `dg:v2` data (keyed by day, one game a day) as each game's first puzzle.
 */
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

  private resultsById() {
    // Migrate on read; the first subsequent write snapshots all valid results under puzzle ids.
    const legacy = this.namespace === "dg:v3" ? this.readResults("dg:v2:results") : [];
    const current = this.readResults(this.resultsKey);
    return new Map([...legacy, ...current].map((r) => [puzzleIdOf(r), r]));
  }

  private writeResults(results: Map<string, PuzzleResult>) {
    this.store.setItem(this.resultsKey, JSON.stringify(Object.fromEntries(results)));
  }

  all(): PuzzleResult[] {
    return [...this.resultsById().values()].sort((a, b) => a.puzzleNumber - b.puzzleNumber || slotOf(a) - slotOf(b));
  }

  get(puzzleId: string): PuzzleResult | null {
    return this.resultsById().get(puzzleId) ?? null;
  }

  /** A puzzle is played once. Reopening its finished board must not replace the result. */
  record(result: PuzzleResult): PuzzleResult {
    const map = this.resultsById();
    const id = puzzleIdOf(result);
    const existing = map.get(id);
    if (existing) return existing;
    map.set(id, result);
    this.writeResults(map);
    return result;
  }

  /** Merge a validated backup in one write. Never displace a result or a live board. */
  importMissing(results: PuzzleResult[]): number {
    const map = this.resultsById();
    let added = 0;
    for (const result of results) {
      const id = puzzleIdOf(result);
      if (map.has(id) || this.loadGameState(id) !== null) continue;
      map.set(id, result);
      added++;
    }
    if (added) this.writeResults(map);
    return added;
  }

  status(puzzleId: string): PuzzleStatus {
    const result = this.get(puzzleId);
    if (result) return result.outcome;
    return this.loadGameState(puzzleId) === null ? "unplayed" : "in-progress";
  }

  loadGameState(puzzleId: string): unknown {
    const key = `${this.namespace}:state:${puzzleId}`;
    const legacy = this.legacyBoards.get(puzzleId);
    return this.readJson(legacy && this.store.getItem(key) === null ? legacy : key);
  }

  saveGameState(puzzleId: string, state: unknown): void {
    this.store.setItem(`${this.namespace}:state:${puzzleId}`, JSON.stringify(state));
  }

  /**
   * Results for the puzzles in the current queue, moved to the day and slot
   * the queue gives them now. Nothing is deleted: a puzzle that leaves the
   * queue keeps its result in `all()`.
   */
  forgetStale(schedule: Iterable<ScheduledPuzzle>): PuzzleResult[] {
    const results = this.resultsById();
    const scheduled: PuzzleResult[] = [];
    for (const { puzzleNumber, slot, puzzleId } of schedule) {
      const result = results.get(puzzleId);
      if (result) scheduled.push({ ...result, puzzleNumber, slot });
    }
    return scheduled.sort((a, b) => a.puzzleNumber - b.puzzleNumber || slotOf(a) - slotOf(b));
  }

  /**
   * Bring in results from the player's account. Per puzzle the earliest
   * finish wins, so a later replay on another device never replaces a result.
   * Unlike `importMissing` (backups), an account result also lands when this
   * device holds an unfinished board for that puzzle: it was finished
   * elsewhere. Merges into what is stored, so a result recorded mid-sync stays.
   */
  mergeEarliest(results: readonly PuzzleResult[]): number {
    const map = this.resultsById();
    let changed = 0;
    for (const result of results) {
      const id = puzzleIdOf(result);
      const existing = map.get(id);
      if (existing && Date.parse(result.completedAt) >= Date.parse(existing.completedAt)) continue;
      map.set(id, result);
      changed++;
    }
    if (changed) this.writeResults(map);
    return changed;
  }

  /**
   * Forget every finished result on this device, with the boards that go with
   * them (legacy day-keyed results included). Used on sign-out: the results
   * are safe in the account, and a shared device should not keep showing them.
   */
  clearResults(): void {
    for (const result of this.all()) this.store.removeItem(`${this.namespace}:state:${puzzleIdOf(result)}`);
    this.store.removeItem(this.resultsKey);
    if (this.namespace === "dg:v3") this.store.removeItem("dg:v2:results");
  }
}

/**
 * The result-line formats games write today, exactly as `@purrhaps/play/labels`
 * builds them (docs/creating-a-game.md, "Result lines"): tries, par, count,
 * percent, score only, out of place. Never a pair count ("24/28 pairs") and
 * never a suffix ("· shortest trail!").
 */
const RESULT_LINES: readonly RegExp[] = [
  /^Solved in \d+\/\d+$/,
  /^\d+ [^·!?/]+ · par \d+$/,
  /^\d+\/\d+ (?!pairs\b)[^·!?/]+$/,
  /^\d+(?:\.\d+)?% [^·!?/]+$/,
  /^Score \d+$/,
  /^(?:In perfect order|\d+ out of place)$/,
  /^Out of tries$/,
];

/** True when `label` is in one of today's result-line formats. */
export function isResultLine(label: string): boolean {
  return RESULT_LINES.some((line) => line.test(label));
}

/**
 * A result's line in today's words. Games have changed their wording since
 * some results were saved ("27/28 pairs in order", "Got the cream · 3/6"):
 * a line in an older format shows its score instead ("Score 96"), and the
 * oldest results, with no line at all, show their tries.
 */
export function formatResultScore(
  result: Pick<PuzzleResult, "outcome" | "tries" | "maxTries" | "scoreLabel" | "score">,
): string {
  const label = result.scoreLabel?.trim();
  if (label && isResultLine(label)) return label;
  // "Out of paws" and other old wordings of a plain loss.
  if (result.outcome === "lost" && (typeof result.score !== "number" || /^out of /i.test(label ?? ""))) return "Out of tries";
  if (label) return `Score ${normalizedScore(result)}`;
  return `Solved in ${result.tries}/${result.maxTries}`;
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

/**
 * Compute stats as of puzzle `today` (the player's current puzzle number).
 * Streaks count days with all of their puzzles finished, won or lost, so
 * pass results placed on the current queue (`ResultStore.forgetStale`).
 */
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
  /** The day's Purr Meter line (`meterShareLine`), shown under the header. */
  meterLine?: string;
}): string {
  const { siteName, puzzleNumber, entries, url, meterLine } = opts;
  const won = entries.filter((e) => e.result.outcome === "won").length;
  const lines = [`${siteName} #${puzzleNumber} · ${won}/${entries.length} beaten`];
  if (meterLine) lines.push(meterLine);
  entries.forEach(({ title, result }, i) => {
    lines.push("", `${i + 1}. ${title} · ${formatResultScore(result)}`);
    if (result.shareBody) lines.push(result.shareBody);
  });
  if (url) lines.push("", url);
  return lines.join("\n");
}
