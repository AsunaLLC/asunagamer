/**
 * Shared pieces of the open-ended puzzles (docs/creating-a-game.md, "Open-ended
 * puzzles"): games where the player makes moves until they solve it, with no
 * limit, and every solve earns points (`openSolveScore` in ./grade). DOM-free.
 */

/**
 * `maxTries` for an open-ended puzzle: the most the host and accounts store.
 * It is a cap on the reported number, not a limit on the player: the result
 * line and the share card carry the real count.
 */
export const OPEN_MAX_TRIES = 100;

/** The moves to report as a result's `tries`: at least 1, at most OPEN_MAX_TRIES. */
export function openTries(used: number): number {
  return Math.max(1, Math.min(OPEN_MAX_TRIES, used));
}

/** The moves to send with `reportGuess`: under the cap, so Mewtex keeps watching however long it takes. */
export function openGuess(used: number): number {
  return Math.max(1, Math.min(OPEN_MAX_TRIES - 1, used));
}

/** Clearly stuck: twice the fewest moves spent and still not solved. "Show answer" gets easier to spot. */
export function struggling(used: number, fewest: number): boolean {
  return used >= 2 * fewest;
}

/** Most squares a share card draws, whatever the move count, so it always fits. */
export const MAX_SHARE_MARKS = 30;

/** Share-card squares, ten to a row: the first MAX_SHARE_MARKS moves, then how many more there were. */
export function shareMarks(marks: readonly string[]): string {
  const rows: string[] = [];
  const shown = marks.slice(0, MAX_SHARE_MARKS);
  for (let i = 0; i < shown.length; i += 10) rows.push(shown.slice(i, i + 10).join(""));
  const more = marks.length - shown.length;
  if (more > 0) rows.push(`and ${more} more`);
  return rows.join("\n");
}
