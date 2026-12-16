/**
 * The Purrhaps voice: a smug cat who is confidently, often wrongly, sure of
 * itself. Lines are picked from the puzzle number, never at random, so a
 * result reads the same on every visit and server and client always agree.
 */

const LINES = {
  won: ["Called it.", "Obviously.", "Never doubted myself.", "Purrfect. As expected.", "Too easy."],
  lost: ["Knocked it off the table.", "Didn't want it anyway.", "That puzzle was rude.", "I meant to do that."],
} as const;

export type LineKind = keyof typeof LINES;

export function pickLine(kind: LineKind, puzzleNumber: number): string {
  const lines = LINES[kind];
  const i = Math.abs(Math.trunc(puzzleNumber)) % lines.length;
  return lines[i] ?? lines[0];
}

/** Share-grid squares for games that mark guesses as right spot / wrong spot / absent. */
export const SHARE_EMOJI = { hit: "🟪", near: "🟧", miss: "⬛" } as const;

/** Lives and streaks are counted in paws. */
export const PAW = "🐾";
