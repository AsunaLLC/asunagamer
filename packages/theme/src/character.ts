import type { Mood } from "./mascot";
import type { Tier } from "./tiers";
import { type LineKind, pickLine } from "./voice";

/** The Purrhaps mascot, who writes each day's game. */
export const CHARACTER = {
  name: "Mewtex",
  bio: "A calico in round glasses and a purple scarf. Writes three puzzles every night, ships them at midnight, and dares you to beat them.",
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

/** Every player win makes Mewtex sulk, even a narrow one. */
export function resultReaction(tier: Tier, seed: number): Reaction {
  if (tier === "missed") return { mood: "smug", line: pickLine("lost", seed) };
  return { mood: "won", line: pickLine(tier === "cleared" ? "scraped" : tier, seed) };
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
  const kind = watchKind(tries, maxTries, options);
  if (!kind) return null;
  return { mood: kind === "watch" ? "smug" : "lost", line: pickLine(kind, puzzleNumber + tries) };
}

/** Which kind of line a guess calls for (see `watchReaction`), or null for an out-of-range report. */
function watchKind(tries: number, maxTries: number, options?: WatchOptions): "watch" | "lowLives" | "lastLife" | null {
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

  return left === 1 ? "lastLife" : left === 2 ? "lowLives" : "watch";
}

/** What Mewtex does on the perch: a face always, a line only when it earns one. */
export interface PerchReaction {
  mood: Mood;
  /** `null`: the face changes, but Mewtex keeps quiet. */
  line: string | null;
}

/** Things the host notices while a puzzle is played. */
export type WatchEvent =
  /** The game reported a guess (`tries` and `options.livesLeft` are untrusted). */
  | { kind: "guess"; tries: number; maxTries: number; options?: WatchOptions }
  /** No moves for a while. */
  | { kind: "idle" }
  /** A move after `idle`. */
  | { kind: "wake" }
  /** The player left the page for a while and came back. */
  | { kind: "back" }
  /** A fresh puzzle opened: `slot` of the day, and whether the one before it was won. */
  | { kind: "open"; slot: number; previousWon: boolean | null };

/** The fewest ms between two lines Mewtex chooses to say; lines that always speak skip it. */
export const WATCH_COOLDOWN_MS = 6000;

export interface Watch {
  /** Mewtex's reaction to `event` at time `now` (ms), or null when it doesn't react at all. */
  react(event: WatchEvent, now: number): PerchReaction | null;
}

/**
 * Mewtex watching one puzzle from the perch. Every guess changes its face;
 * plain guesses get words only when the last line is `cooldownMs` old, so it
 * never talks over the player. The moments that matter always get a line:
 * the first move, low lives, a nap, waking, the player coming back, and a
 * fresh puzzle opening. Lines are picked from `seed` and the count of lines
 * so far, never at random.
 */
export function createWatch(seed: number, cooldownMs = WATCH_COOLDOWN_MS): Watch {
  let said = 0;
  let lastLineAt = Number.NEGATIVE_INFINITY;
  const say = (kind: LineKind, mood: Mood, now: number): PerchReaction => {
    lastLineAt = now;
    return { mood, line: pickLine(kind, seed + said++) };
  };

  return {
    react(event, now) {
      switch (event.kind) {
        case "idle":
          return say("idle", "napping", now);
        case "wake":
          return say("wake", "smug", now);
        case "back":
          return say("back", "smug", now);
        case "open":
          if (event.slot === 3) return say("finalPuzzle", "smug", now);
          if (event.slot === 2 && event.previousWon !== null) return say(event.previousWon ? "handoffGood" : "handoffBad", "smug", now);
          return null;
        case "guess": {
          const kind = watchKind(event.tries, event.maxTries, event.options);
          if (!kind) return null;
          if (kind !== "watch") return say(kind, "lost", now);
          if (event.tries === 1) return say("firstMove", "smug", now);
          if (now - lastLineAt >= cooldownMs) return say("watch", "smug", now);
          return { mood: "smug", line: null };
        }
      }
    },
  };
}
