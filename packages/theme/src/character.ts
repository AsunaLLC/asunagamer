import type { Mood } from "./mascot";
import type { Tier } from "./tiers";
import { type LineKind, pickLine } from "./voice";

/** The Purrhaps mascot, who writes each day's game. */
export const CHARACTER = {
  name: "Mewtex",
  bio: "A calico in round glasses with a favorite purple keycap. Writes three puzzles every night, ships them at midnight, and dares you to beat them.",
} as const;

/** What Mewtex says, and how it looks saying it. */
export interface Reaction {
  mood: Mood;
  line: string;
}

/** Options for `watchReaction` when a game has no lives or reports exact lives left. */
export interface WatchOptions {
  /**
   * Whether the game has lives that run out (default `true` for backward
   * compatibility). When `false`, Mewtex only uses neutral `watch` lines and
   * never mentions lives remaining.
   */
  lives?: boolean;
  /**
   * Explicit lives left reported by the game, or `null` when the game has no
   * lives. Overrides `maxTries - tries` when provided.
   */
  livesLeft?: number | null;
}

/**
 * Mewtex's reaction to a finished puzzle, by score tier: beaten and grumpy on
 * a Purrfect, sulking on a Great or Good, smug on a scrape (Cleared), and
 * gloating when you're knocked off.
 */
export function resultReaction(tier: Tier, seed: number): Reaction {
  if (tier === "missed") return { mood: "lost", line: pickLine("lost", seed) };
  if (tier === "cleared") return { mood: "smug", line: pickLine("scraped", seed) };
  return { mood: "won", line: pickLine(tier === "purrfect" ? "purrfect" : "won", seed) };
}

/**
 * Mewtex's reaction after a guess: lives-remaining lines only when the game
 * has lives and is down to 1 or 2 left, and neutral `watch` lines otherwise.
 * `tries` and `options.livesLeft` come from the game and are untrusted:
 * out-of-range values get null.
 */
export function watchReaction(
  tries: number,
  maxTries: number,
  puzzleNumber: number,
  options?: WatchOptions,
): Reaction | null {
  if (!Number.isInteger(tries) || tries < 1 || tries >= maxTries) return null;

  let left: number | null;
  if (options?.lives === false || options?.livesLeft === null) {
    left = null;
  } else if (options?.livesLeft !== undefined) {
    if (!Number.isInteger(options.livesLeft) || options.livesLeft < 0 || options.livesLeft > maxTries) {
      return null;
    }
    if (options.livesLeft === 0) return null;
    left = options.livesLeft;
  } else {
    left = maxTries - tries;
  }

  const kind: LineKind = left === 1 ? "lastLife" : left === 2 ? "lowLives" : "watch";
  return { mood: kind === "watch" ? "smug" : "lost", line: pickLine(kind, puzzleNumber + tries) };
}
