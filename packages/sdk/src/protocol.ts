/**
 * Purrhaps SDK protocol, v1.
 *
 * A game is an untrusted bundle running in a sandboxed iframe with an opaque
 * origin. It talks to the host only through these postMessage envelopes.
 *
 *   game → host  ready                     (game loaded, waiting for init)
 *   host → game  init                      (puzzle payload + saved state + fonts)
 *   game → host  state | guess | complete | error
 *
 * Bump PROTOCOL_VERSION for breaking changes; hosts must keep supporting old
 * versions for as long as old bundles are scheduled.
 */
export const PROTOCOL = "daily-guesser";
export const PROTOCOL_VERSION = 1;

export type Outcome = "won" | "lost";

/** Upper bound on the share body a game may send, in characters. */
export const MAX_SHARE_BODY_LENGTH = 600;
/** Upper bound on the single-line score label a game may send, in characters. */
export const MAX_SCORE_LABEL_LENGTH = 80;
/** Matches emoji (Extended_Pictographic, keycap sequences, and regional flags). */
export const EMOJI_PATTERN = /(?:\p{Extended_Pictographic}|[0-9#*]\uFE0F?\u20E3|\p{Regional_Indicator}{2})/u;
/** Upper bound on serialized game state, in characters. */
export const MAX_STATE_LENGTH = 64_000;

/** Most fonts a host may send, and the largest file it may send. */
export const MAX_HOST_FONTS = 4;
export const MAX_HOST_FONT_BYTES = 512 * 1024;

/**
 * A font file the host hands to the game, so a bundle doesn't have to inline
 * its own copy. `connectToHost` installs these before it resolves; games
 * never see them in `init`. Optional and additive within v1: older games
 * ignore it, and a game that gets none falls back to its CSS font stack.
 */
export interface HostFont {
  family: string;
  /** The font file itself (woff2), copied to the game. */
  data: ArrayBuffer;
  /** CSS font-weight descriptor, e.g. "200 1000" for a variable font. */
  weight?: string;
  style?: "normal" | "italic";
}

export interface InitMessage<P = unknown, S = unknown> {
  type: "init";
  puzzleNumber: number;
  maxTries: number;
  puzzle: P;
  /** State the game previously saved for this puzzle, or null. */
  savedState: S | null;
  /** Fonts from the host. Consumed by `connectToHost`; absent from the init games receive. */
  fonts?: HostFont[];
}

export type HostToGame = InitMessage;

export interface CompleteResult {
  outcome: Outcome;
  /** Tries used, 1..maxTries. */
  tries: number;
  /** Spoiler-free text for the share card, e.g. an emoji grid. */
  shareBody: string;
  /** Game-defined cat-themed result headline (single line, ≤ 80 chars). */
  scoreLabel?: string;
  /** Normalized integer score 0..100 for cross-game tiers and stats. */
  score?: number;
  /** True when the player achieved the game's top ("Purrfect") result. */
  perfect?: boolean;
}

/** Optional metadata sent with `reportGuess`. Additive in protocol v1. */
export interface GuessMeta {
  /**
   * Lives left after this move (non-negative integer), or `null` when this game
   * has no lives (e.g. every round is played). Omit when the game uses
   * `maxTries - tries` as lives left (or declares `lives: false` in its manifest).
   */
  livesLeft?: number | null;
}

export type GameToHost =
  | { type: "ready" }
  | { type: "state"; state: unknown }
  | ({ type: "guess"; tries: number } & GuessMeta)
  | ({ type: "complete" } & CompleteResult)
  | { type: "error"; message: string };

export interface Envelope<M> {
  protocol: typeof PROTOCOL;
  version: typeof PROTOCOL_VERSION;
  message: M;
}

export function wrap<M>(message: M): Envelope<M> {
  return { protocol: PROTOCOL, version: PROTOCOL_VERSION, message };
}

/** Extract the message from an envelope, or null if `data` is not one of ours. */
export function unwrap(data: unknown): { type: string; [k: string]: unknown } | null {
  if (typeof data !== "object" || data === null) return null;
  const env = data as Partial<Envelope<unknown>>;
  if (env.protocol !== PROTOCOL || env.version !== PROTOCOL_VERSION) return null;
  const msg = env.message as { type?: unknown } | undefined;
  if (typeof msg !== "object" || msg === null || typeof msg.type !== "string") return null;
  return msg as { type: string };
}
