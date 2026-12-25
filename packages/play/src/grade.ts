/**
 * The Purrhaps score ladder (docs/creating-a-game.md, "Scoring & Result Standard").
 *
 * The score alone decides the result: 0 is Knocked off, 1..59 Cleared, 60..79
 * Good, 80..99 Great, 100 (or `perfect`) Purrfect. Games never decide won or
 * lost themselves: they work out a 0..100 score and pass it to `grade`, which
 * sets the outcome. `pnpm lint:scoring` fails a game that writes `outcome`
 * itself.
 *
 * Knocked off means nothing went right: no answer found, no part done, or no
 * better than blind play (the chance line). Anything better scores at least 1.
 */
import type { CompleteResult } from "@purrhaps/sdk";

/** The lowest score in each tier above Knocked off. */
export const LADDER = { cleared: 1, good: 60, great: 80, purrfect: 100 } as const;

/** Where a one-answer game's slowest solve lands: Cleared, never Good. */
export const SLOWEST_SOLVE = 40;

export interface Graded {
  outcome: CompleteResult["outcome"];
  score: number;
  perfect: boolean;
}

/** Round and clamp to an integer 0..100. NaN counts as 0. */
export function clampScore(score: number): number {
  return Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : 0;
}

/**
 * The result fields every game sends: the outcome comes from the score (0 is a
 * loss, anything else a win), and only a win can be perfect.
 */
export function grade({ score, perfect = false }: { score: number; perfect?: boolean }): Graded {
  const s = clampScore(score);
  return { outcome: s === 0 ? "lost" : "won", score: s, perfect: s > 0 && (perfect || s === 100) };
}

/**
 * A raw measure rescaled onto the ladder: 0 at or below `chance` (what blind
 * play gets), 100 at `max`, and at least 1 for anything above chance.
 */
export function aboveChance(raw: number, chance: number, max: number): number {
  if (!(raw > chance) || !(max > chance)) return 0;
  return Math.max(1, clampScore((100 * (raw - chance)) / (max - chance)));
}

/**
 * Like `aboveChance`, but bent so a raw measure of `good` lands on Good (60):
 * 0 at or below `chance`, 1..59 up to `good`, then 60..100 up to `max`. For
 * accuracy-style measures where a linear rescale would leave solid play Cleared.
 */
export function bandScore(raw: number, chance: number, good: number, max = 100): number {
  if (!(raw > chance) || !(good > chance) || !(max > good)) return 0;
  if (raw >= max) return 100;
  if (raw < good) return Math.min(LADDER.good - 1, Math.max(1, Math.round((LADDER.good * (raw - chance)) / (good - chance))));
  return clampScore(LADDER.good + ((100 - LADDER.good) * (raw - good)) / (max - good));
}

/**
 * Several parts (questions, rounds, machines), each scored 0..100: the
 * average, and at least 1 when any part scored, so one part done is Cleared.
 */
export function averageParts(parts: readonly number[]): number {
  if (parts.length === 0) return 0;
  const sum = parts.reduce((n, p) => n + clampScore(p), 0);
  return sum === 0 ? 0 : Math.max(1, Math.round(sum / parts.length));
}

/**
 * A one-answer game's score by how much it took: `100` up to `best`, falling
 * evenly to SLOWEST_SOLVE at `worst`, so the slowest solve is always Cleared.
 * Unsolved is 0.
 */
export function solveScore(solved: boolean, used: number, best: number, worst: number): number {
  if (!solved) return 0;
  if (used <= best || worst <= best) return 100;
  const t = Math.min(1, (used - best) / (worst - best));
  return Math.round(100 - t * (100 - SLOWEST_SOLVE));
}

/** The least any solve of an open-ended puzzle earns (`openSolveScore`): Cleared, however long it took. */
export const OPEN_SOLVE_FLOOR = 50;
/** What the second and third shortest real routes earn: both Great. */
export const OPEN_ROUTE_SCORES = [100, 95, 85] as const;

/**
 * An open-ended puzzle's score: the player makes moves until they solve it,
 * with no limit, and every solve earns points. `lengths` are the lengths its
 * real routes have (`routeLengths` in ./routes, shortest first, up to three).
 *
 * The shortest is Purrfect (100), the next real length 95 and the one after
 * 85, both Great. From there the score eases down with every extra move,
 * quickly at first and then ever more slowly, towards OPEN_SOLVE_FLOOR: about
 * 64 (Good) for twice the fewest moves, 54 (Cleared) for five times as many.
 *
 * `spread` sets how fast it eases: moves as a share of it. It is the fewest
 * moves unless a game says otherwise (Catwalk counts tries, where the fewest
 * is 1). Unsolved (the player gave up) is 0.
 */
export function openSolveScore(solved: boolean, used: number, lengths: readonly number[], spread = lengths[0] ?? 1): number {
  if (!solved || lengths.length === 0) return 0;
  const rung = lengths.slice(0, OPEN_ROUTE_SCORES.length).findIndex((n) => used <= n);
  if (rung >= 0) return OPEN_ROUTE_SCORES[rung]!;
  const last = Math.min(lengths.length, OPEN_ROUTE_SCORES.length) - 1;
  // With one known length, the first move past it still starts from the next rung down.
  const from = last === 0 ? OPEN_ROUTE_SCORES[1] : OPEN_ROUTE_SCORES[last]!;
  const extra = (used - lengths[last]!) / Math.max(1, spread);
  return clampScore(OPEN_SOLVE_FLOOR + (from - OPEN_SOLVE_FLOOR) / (1 + 2 * extra));
}

export type LadderTier = "missed" | "cleared" | "good" | "great" | "purrfect";

/** The tier a graded result lands in; the same rule as the host's `scoreTier`. */
export function ladderTier({ outcome, score, perfect }: Graded): LadderTier {
  if (outcome === "lost") return "missed";
  if (perfect || score >= LADDER.purrfect) return "purrfect";
  if (score >= LADDER.great) return "great";
  if (score >= LADDER.good) return "good";
  return "cleared";
}
