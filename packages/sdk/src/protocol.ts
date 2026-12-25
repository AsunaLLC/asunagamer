/**
 * Purrhaps SDK protocol, v1.
 *
 * A game is an untrusted bundle running in a sandboxed iframe with an opaque
 * origin. It talks to the host only through these postMessage envelopes.
 *
 *   game → host  ready                     (game loaded, waiting for init)
 *   host → game  init                      (puzzle payload + saved state + fonts + viewport)
 *   game → host  state | guess | complete | error
 *   game → host  size | scroll             (the frame grows to fit; the host page scrolls)
 *   game → host  field                     (the focused text field, kept above the phone keyboard)
 *   host → game  viewport                  (screen height and the part of the game on screen)
 *   host → game  units                     (the player changed their units of measure)
 *   game → host  sound | music             (play a named cue; pause or resume the music)
 *   host → game  sound                     (the player switched sound effects on or off)
 *
 * Bump PROTOCOL_VERSION for breaking changes; hosts must keep supporting old
 * versions for as long as old bundles are scheduled.
 *
 * Additive within v1, so old and new bundles and hosts mix safely:
 * - `init.fonts`.
 * - Page scrolling (`size`, `scroll`, `viewport` and `init.viewport`). A host
 *   that understands `size` makes the frame as tall as the game, so the whole
 *   page scrolls instead of the frame. Old hosts ignore `size` and `scroll`; a
 *   game that never sends `size` keeps a screen-high frame that scrolls inside.
 *   A game knows the host sizes it when `init` carries a `viewport`.
 * - Units of measure (`init.units`, `units`). Games always see `init.units`
 *   (metric when an older host sends none) and hear changes through
 *   `onUnitsChange`.
 * - Sound (`sound`, `music`, `init.sound`). A game names a cue from
 *   `SOUND_CUES` and the host plays it: games ship no audio of their own.
 *   Old hosts ignore both messages, so an old host simply stays quiet.
 *   `init.sound` and the host's `sound` message say whether the player has
 *   sound effects on, for the one game allowed its own audio (a rhythm game).
 * - Text fields (`field`, `viewport.keyboard`). While a text field has focus,
 *   the game says where it is (with its Submit button and the clue it
 *   answers), and the host keeps them above the phone's on-screen keyboard.
 *   The host says how much of the screen the keyboard covers, so the game can
 *   compact its layout. Old hosts send neither; old games ignore both.
 */
import type { FieldSpans } from "./keyboard";
import type { UnitPrefs } from "./units";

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

/** Tallest a host makes a game frame, in CSS px. Anything taller scrolls inside the frame. */
export const MAX_FRAME_HEIGHT = 20_000;
/** Furthest a host page may sit from a game frame, in CSS px (bounds `ViewportInfo.scroll`). */
const MAX_PAGE_OFFSET = 1_000_000;

/**
 * What the host tells a game about the screen. Games size "fit on one screen"
 * layouts to `height` (exposed as the CSS variable `--pp-viewport-height`), not
 * to `100vh`/`100dvh`, which measure the frame: as tall as the game itself.
 */
export interface ViewportInfo {
  /** Screen height the host gives the game, in CSS px (under its bars). */
  height: number;
  /** The part of the game on screen right now: from `top` to `bottom`, in the game's document px. */
  top: number;
  bottom: number;
  /**
   * The game's document y at the top edge of the host's screen (under its top
   * bar), unclamped: negative while the frame starts lower down. Scrolling the
   * host page by n px adds n, so a still pointer's client y in the game grows by n.
   */
  scroll: number;
  /**
   * How much of the screen a phone's on-screen keyboard covers while the
   * game has focus, in CSS px (0 or absent: none). Additive in v1.
   */
  keyboard?: number;
}

/** Validate an untrusted viewport (either side may call it). */
export function parseViewport(value: unknown): ViewportInfo | null {
  if (typeof value !== "object" || value === null) return null;
  const { height, top, bottom, scroll, keyboard } = value as Record<string, unknown>;
  const ok = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= MAX_FRAME_HEIGHT;
  if (!ok(height) || !ok(top) || !ok(bottom) || bottom < top) return null;
  if (typeof scroll !== "number" || !Number.isFinite(scroll) || Math.abs(scroll) > MAX_PAGE_OFFSET) return null;
  if (keyboard !== undefined && !ok(keyboard)) return null;
  return keyboard ? { height, top, bottom, scroll, keyboard } : { height, top, bottom, scroll };
}

/** Validate an untrusted `field` message's spans: null when no field has focus, or when malformed. */
export function parseFieldSpans(value: unknown): FieldSpans | null {
  if (typeof value !== "object" || value === null) return null;
  const { field, group, context } = value as Record<string, unknown>;
  const span = (s: unknown) => {
    if (typeof s !== "object" || s === null) return null;
    const { top, bottom } = s as Record<string, unknown>;
    const ok = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= MAX_FRAME_HEIGHT;
    return ok(top) && ok(bottom) && bottom >= top ? { top, bottom } : null;
  };
  const f = span(field);
  if (!f) return null;
  const spans: FieldSpans = { field: f };
  for (const [key, value] of [["group", group], ["context", context]] as const) {
    if (value === undefined) continue;
    const s = span(value);
    if (!s) return null;
    spans[key] = s;
  }
  return spans;
}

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
  /** Sent by hosts that size the frame to the game; consumed by `connectToHost` (see `pageView`). */
  viewport?: ViewportInfo;
  /**
   * The player's units of measure. Always set in the init games receive
   * (`connectToHost` validates it and falls back to metric); follow changes
   * with `onUnitsChange`.
   */
  units?: UnitPrefs;
  /** Whether sound effects are on. Additive in v1: a game that gets none assumes on. */
  sound?: SoundPrefs;
}

export type HostToGame =
  | InitMessage
  | ({ type: "viewport" } & ViewportInfo)
  | { type: "units"; units: UnitPrefs }
  | ({ type: "sound" } & SoundPrefs);

/**
 * The closed list of sounds a game may ask the host to play. The host owns
 * what each one sounds like; anything else a game sends is ignored.
 */
export const SOUND_CUES = [
  "select",
  "deselect",
  "grab",
  "drop",
  "nudge",
  "submit",
  "correct",
  "close",
  "wrong",
  "life-lost",
  "reveal",
  "bounce",
] as const;
export type SoundCue = (typeof SOUND_CUES)[number];

export function isSoundCue(value: unknown): value is SoundCue {
  return typeof value === "string" && (SOUND_CUES as readonly string[]).includes(value);
}

/** Most cues a host plays from one game per second; the rest are dropped. */
export const MAX_SOUNDS_PER_SECOND = 10;

/** What the player has switched on, as far as a game needs to know. */
export interface SoundPrefs {
  effects: boolean;
}

export function parseSoundPrefs(value: unknown): SoundPrefs | null {
  if (typeof value !== "object" || value === null) return null;
  const { effects } = value as Record<string, unknown>;
  return typeof effects === "boolean" ? { effects } : null;
}

/** A game's request about the host's background music: "off" while it plays its own (a rhythm game). */
export type MusicMode = "on" | "off";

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
  /**
   * A loss whose board stays playable: the player may keep going to finish it,
   * unscored. Bundles from before open-ended puzzles had no move limit send
   * it (see docs/creating-a-game.md); new games don't need it. The result
   * stands; the host records it and keeps out of the way (the results stay
   * collapsed, the board keeps saving). Only with `outcome: "lost"`.
   * Additive in protocol v1.
   */
  continues?: boolean;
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
  | { type: "error"; message: string }
  /** The game's content height in CSS px, so the host can make the frame fit it. */
  | { type: "size"; height: number }
  /** Scroll the host page by `by` px (drag edge-scrolling, revealing part of the game). */
  | { type: "scroll"; by: number }
  /** Play one of `SOUND_CUES`. */
  | { type: "sound"; cue: SoundCue }
  /** Ask the host to pause ("off") or resume ("on") its background music. */
  | { type: "music"; mode: MusicMode }
  /** The focused text field and its buttons, in the game's document px; `field: null` once none has focus. */
  | ({ type: "field" } & (FieldSpans | { field: null }));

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
