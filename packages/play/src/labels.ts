/**
 * The result-line formats every Purrhaps game uses (docs/creating-a-game.md,
 * "Result lines"). One number, and the score comes only from it; the host's tier
 * pill says how good it was, so labels carry no "Purrfect!" or other suffixes.
 */

/** Games you can win on the first try: "Solved in 3/6". */
export function triesLabel(used: number, max: number): string {
  return `Solved in ${used}/${max}`;
}

/**
 * Games that need a minimum number of moves: "5 scans (Purrfect in 4)". The
 * fewest moves is called par in code, never to players: they see "Purrfect in N".
 */
export function parLabel(used: number, unit: readonly [one: string, many: string], par: number): string {
  return `${used} ${used === 1 ? unit[0] : unit[1]} (Purrfect in ${par})`;
}

/** One-shot games scored by items: "9/12 paw prints". */
export function countLabel(got: number, total: number, unit: string): string {
  return `${got}/${total} ${unit}`;
}

/** Games scored by closeness: "87.3% accuracy". Whole percent unless `decimals` says otherwise. */
export function percentLabel(percent: number, unit: string, decimals = 0): string {
  return `${percent.toFixed(decimals)}% ${unit}`;
}

/** Ordering/ranking games: a plain 0..100 score, e.g. "Score 80", "Score 100". */
export function scoreOnlyLabel(score: number): string {
  return `Score ${Math.max(0, Math.min(100, Math.round(score)))}`;
}

/** Ordering games: how many items you'd have to move to fix the order. */
export function outOfPlaceLabel(misplaced: number): string {
  return misplaced === 0 ? "In perfect order" : `${misplaced} out of place`;
}

/** A tries or par ("Purrfect in N") game that ran out of tries. */
export const OUT_OF_TRIES = "Out of tries";

/** An open-ended puzzle (no limit on moves) where the player asked to see the answer. */
export const GAVE_UP = "Gave up";

/** @deprecated Prefer `OUT_OF_TRIES`. Alias kept for existing callers. */
export const OUT_OF_PAWS = OUT_OF_TRIES;
