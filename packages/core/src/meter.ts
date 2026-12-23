/**
 * The Purr Meter: one meter per day, 100 points a puzzle, with Mewtex's line
 * to beat. Pure and DOM-free; the host animates it. Computed from stored
 * results, so days played before it existed get one too.
 */
import { normalizedScore, type PuzzleResult, scoreTier, type ScoreTier, slotOf } from "./results";

/** Points to beat Mewtex: averaging 67 a puzzle (Good) over three. */
export const DAY_TARGET = 200;
/** The halfway tick, a small early win on a bad day. */
export const DAY_HALFWAY = 100;
/** Points a puzzle is worth at most. */
export const PUZZLE_POINTS = 100;
/**
 * A loss counts for at most this much. Under the score ladder every loss
 * scores 0; this only caps results saved before it, when games gave losses
 * partial credit (0 to 64).
 */
export const LOSS_CAP = 30;

/** What one finished puzzle adds to the day's meter. */
export function dayPoints(result: Pick<PuzzleResult, "outcome" | "tries" | "maxTries" | "score">): number {
  const score = normalizedScore(result);
  return result.outcome === "lost" ? Math.min(LOSS_CAP, score) : score;
}

/**
 * The day's tier from its finished puzzles (all of them, once the day is
 * done): Knocked off without a win, Purrfect only for a sweep of Purrfects,
 * otherwise the tier of the average a puzzle put on the meter (capped at 99,
 * so only a sweep is Purrfect). Null before anything is finished.
 */
export function dayTier(results: readonly Pick<PuzzleResult, "outcome" | "tries" | "maxTries" | "score" | "perfect">[]): ScoreTier | null {
  if (!results.length) return null;
  if (!results.some((r) => r.outcome === "won")) return "missed";
  if (results.every((r) => scoreTier(r) === "purrfect")) return "purrfect";
  const average = Math.round(results.reduce((sum, r) => sum + dayPoints(r), 0) / results.length);
  return scoreTier({ outcome: "won", tries: 1, maxTries: 1, score: Math.min(99, average), perfect: false });
}

export interface MeterSegment {
  slot: number;
  points: number;
  tier: ScoreTier;
}

export interface DayMeter {
  /** Finished puzzles in slot order. */
  segments: MeterSegment[];
  total: number;
  /** Most the day can score (100 a puzzle). */
  max: number;
  target: number;
  halfway: number;
  /** Every puzzle of the day is finished. */
  done: boolean;
  /** The total reached Mewtex's line (it can happen before the day is done). */
  beat: boolean;
  /** Every puzzle of the day finished Purrfect. */
  purrfect: boolean;
  /** The day's tier so far (`dayTier` of the finished puzzles), the meter's one colour. Null while empty. */
  tier: ScoreTier | null;
}

/**
 * What a puzzle did to the day's meter: the total before and after it, and
 * whether it carried the meter over Mewtex's line. Only puzzles in earlier
 * slots count as "before", so reopening a result tells the same story.
 */
export function meterStep(results: readonly PuzzleResult[], slot: number, puzzlesPerDay: number): { before: number; after: DayMeter; crossed: boolean } {
  const upTo = dayMeter(results.filter((r) => slotOf(r) <= slot), puzzlesPerDay);
  const before = upTo.segments.filter((s) => s.slot < slot).reduce((sum, s) => sum + s.points, 0);
  return { before, after: upTo, crossed: before < upTo.target && upTo.beat };
}

/** The meter for one day, from that day's results (other days' results are ignored if `puzzleNumber` is given). */
export function dayMeter(results: readonly PuzzleResult[], puzzlesPerDay: number, puzzleNumber?: number): DayMeter {
  const bySlot = new Map<number, PuzzleResult>();
  for (const r of results) {
    if (puzzleNumber !== undefined && r.puzzleNumber !== puzzleNumber) continue;
    const slot = slotOf(r);
    if (slot >= 1 && slot <= puzzlesPerDay && !bySlot.has(slot)) bySlot.set(slot, r);
  }
  const sorted = [...bySlot].sort(([a], [b]) => a - b);
  const segments = sorted.map(([slot, r]) => ({ slot, points: dayPoints(r), tier: scoreTier(r) }));
  const total = segments.reduce((sum, s) => sum + s.points, 0);
  const max = puzzlesPerDay * PUZZLE_POINTS;
  const done = segments.length >= puzzlesPerDay;
  return {
    segments,
    total,
    max,
    target: Math.min(DAY_TARGET, max),
    halfway: Math.min(DAY_HALFWAY, max),
    done,
    beat: total >= Math.min(DAY_TARGET, max),
    // The same test as a clean sweep: every puzzle in the Purrfect tier.
    purrfect: done && segments.every((s) => s.tier === "purrfect"),
    tier: dayTier(sorted.map(([, r]) => r)),
  };
}

/** How a finished day went against Mewtex: the end-of-day finale's verdict. */
export type DayVerdict = "purrfect" | "beat" | "short";

/** The verdict for a finished day (`meter.done`): a Purrfect sweep, over Mewtex's line, or short of it. */
export function dayVerdict(meter: Pick<DayMeter, "purrfect" | "beat">): DayVerdict {
  if (meter.purrfect) return "purrfect";
  return meter.beat ? "beat" : "short";
}

/** One spoiler-free share line, e.g. "Purr meter 227/300 · you beat Mewtex". */
export function meterShareLine(meter: DayMeter): string {
  const verdict = meter.purrfect ? "a Purrfect day" : meter.beat ? "you beat Mewtex" : `${meter.target - meter.total} short of Mewtex`;
  return `Purr meter ${meter.total}/${meter.max} · ${verdict}`;
}

/**
 * Days (finished, in full) that beat Mewtex's line: the current run ending
 * today or yesterday, and the longest run.
 */
export function mewtexStreaks(
  results: readonly PuzzleResult[],
  today: number,
  puzzlesPerDay: number,
): { current: number; best: number; days: number } {
  const byDay = new Map<number, PuzzleResult[]>();
  for (const r of results) byDay.set(r.puzzleNumber, [...(byDay.get(r.puzzleNumber) ?? []), r]);
  const beaten = new Set<number>();
  for (const [n, rs] of byDay) {
    const m = dayMeter(rs, puzzlesPerDay);
    if (m.done && m.beat) beaten.add(n);
  }
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const n of [...beaten].sort((a, b) => a - b)) {
    run = prev !== null && n === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = n;
  }
  let cursor = beaten.has(today) ? today : today - 1;
  let current = 0;
  while (beaten.has(cursor)) {
    current++;
    cursor--;
  }
  return { current, best, days: beaten.size };
}
