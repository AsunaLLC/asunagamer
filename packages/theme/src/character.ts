import type { Mood } from "./mascot";
import { type LineKind, pickLine } from "./voice";

/** The Purrhaps mascot, who writes each day's game. */
export const CHARACTER = {
  name: "Mewtex",
  bio: "A tiny computer who is also a cat. Writes a new game every night, ships it at midnight, and dares you to beat it.",
} as const;

/** What Mewtex says, and how it looks saying it. */
export interface Reaction {
  mood: Mood;
  line: string;
}

/**
 * Mewtex's reaction after a guess, from how many lives are left.
 * `tries` comes from the game and is untrusted: out-of-range values get null.
 */
export function watchReaction(tries: number, maxTries: number, puzzleNumber: number): Reaction | null {
  if (!Number.isInteger(tries) || tries < 1 || tries >= maxTries) return null;
  const left = maxTries - tries;
  const kind: LineKind = left === 1 ? "lastLife" : left === 2 ? "lowLives" : "watch";
  return { mood: kind === "watch" ? "smug" : "lost", line: pickLine(kind, puzzleNumber + tries) };
}
