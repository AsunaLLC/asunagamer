/**
 * Host-side SDK. The host owns the daily schedule, persistence and stats;
 * the game only renders and scores. Every message from a game is untrusted
 * and validated here before it reaches the host's handlers.
 */
import {
  type CompleteResult,
  EMOJI_PATTERN,
  parseFieldSpans,
  type GuessMeta,
  type InitMessage,
  MAX_FRAME_HEIGHT,
  MAX_SCORE_LABEL_LENGTH,
  MAX_SHARE_BODY_LENGTH,
  MAX_SOUNDS_PER_SECOND,
  MAX_STATE_LENGTH,
  isSoundCue,
  type MusicMode,
  type SoundCue,
  type SoundPrefs,
  unwrap,
  type ViewportInfo,
  wrap,
} from "./protocol";
import type { FieldSpans } from "./keyboard";
import type { UnitPrefs } from "./units";

export interface HostHandlers {
  onReady?(): void;
  onState?(state: unknown): void;
  onGuess?(tries: number, meta?: GuessMeta): void;
  onComplete(result: CompleteResult): void;
  onError?(message: string): void;
  /** The game's content height, in whole CSS px within 1..MAX_FRAME_HEIGHT. */
  onSize?(height: number): void;
  /** The game asks to scroll the page by `by` px (within ±MAX_FRAME_HEIGHT); the host decides how far it may go. */
  onScroll?(by: number): void;
  /** The game asks for a sound cue: always one of `SOUND_CUES`, at most `MAX_SOUNDS_PER_SECOND` a second. */
  onSound?(cue: SoundCue): void;
  /** The game asks to pause ("off") or resume ("on") the background music. */
  onMusic?(mode: MusicMode): void;
  /** The game's focused text field and its buttons (in the game's document px), or null once none has focus. */
  onField?(spans: FieldSpans | null): void;
}

/** Tell a game the player switched sound effects on or off. */
export function postSound(frame: { contentWindow: Pick<Window, "postMessage"> | null }, prefs: SoundPrefs): void {
  frame.contentWindow?.postMessage(wrap({ type: "sound", effects: prefs.effects }), "*");
}

/** Tell a game the player changed their units of measure. */
export function postUnits(frame: { contentWindow: Pick<Window, "postMessage"> | null }, units: UnitPrefs): void {
  frame.contentWindow?.postMessage(wrap({ type: "units", units }), "*");
}

/** Tell a game which part of it is on screen, and how much screen it has. */
export function postViewport(frame: { contentWindow: Pick<Window, "postMessage"> | null }, viewport: ViewportInfo): void {
  frame.contentWindow?.postMessage(wrap({ type: "viewport", ...viewport }), "*");
}

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export interface MessageSource {
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
  removeEventListener(type: "message", listener: (event: MessageEvent) => void): void;
}

/** Validate an untrusted `guess` message. Returns null if malformed. */
export function parseGuess(
  msg: Record<string, unknown>,
  maxTries?: number,
): { tries: number; meta?: GuessMeta } | null {
  const { tries, livesLeft } = msg;
  if (typeof tries !== "number" || !Number.isInteger(tries)) return null;
  if (livesLeft === undefined) return { tries };
  if (livesLeft === null) return { tries, meta: { livesLeft: null } };
  if (
    typeof livesLeft !== "number" ||
    !Number.isInteger(livesLeft) ||
    livesLeft < 0 ||
    (maxTries !== undefined && livesLeft > maxTries)
  ) {
    return null;
  }
  return { tries, meta: { livesLeft: livesLeft === 0 ? 0 : livesLeft } };
}

export interface CompleteRules {
  /**
   * Enforce the score ladder (docs/creating-a-game.md): a loss scores 0 and is
   * never perfect, and a scored win scores at least 1. Live games must; saved
   * results from before the ladder (profile imports) need not.
   */
  ladder?: boolean;
}

/** Validate an untrusted `complete` message against the puzzle's rules. */
export function parseCompleteResult(msg: Record<string, unknown>, maxTries: number, rules: CompleteRules = {}): CompleteResult | null {
  const { outcome, tries, shareBody, scoreLabel, score, perfect, continues } = msg;
  if (outcome !== "won" && outcome !== "lost") return null;
  if (!Number.isInteger(tries) || (tries as number) < 1 || (tries as number) > maxTries) return null;
  if (typeof shareBody !== "string" || shareBody.length > MAX_SHARE_BODY_LENGTH) return null;

  const result: CompleteResult = { outcome, tries: tries as number, shareBody };

  if (scoreLabel !== undefined) {
    if (
      typeof scoreLabel !== "string" ||
      scoreLabel.length > MAX_SCORE_LABEL_LENGTH ||
      /[\r\n]/.test(scoreLabel) ||
      EMOJI_PATTERN.test(scoreLabel)
    ) {
      return null;
    }
    const trimmed = scoreLabel.trim();
    if (trimmed.length === 0) return null;
    result.scoreLabel = trimmed;
  }

  if (score !== undefined) {
    if (typeof score !== "number" || !Number.isInteger(score) || score < 0 || score > 100) {
      return null;
    }
    result.score = score === 0 ? 0 : score;
  }

  if (perfect !== undefined) {
    if (typeof perfect !== "boolean") return null;
    result.perfect = perfect;
  }

  if (continues !== undefined) {
    if (typeof continues !== "boolean") return null;
    if (continues && outcome === "lost") result.continues = true;
  }

  if (rules.ladder) {
    if (outcome === "lost" && ((result.score ?? 0) !== 0 || result.perfect)) return null;
    if (outcome === "won" && result.score === 0) return null;
  }

  return result;
}

/**
 * Wire a game iframe to the host. Sends `init` whenever the game says
 * `ready` (including after it reloads). `init` may be a promise (e.g. while
 * fonts load): listening starts at once, so an early `ready` is never missed.
 * Returns a function that detaches.
 */
export function attachGame(
  frame: { contentWindow: Pick<Window, "postMessage"> | null },
  init: Omit<InitMessage, "type"> | PromiseLike<Omit<InitMessage, "type">>,
  handlers: HostHandlers,
  listenOn: MessageSource = window,
): () => void {
  let completed = false;
  let detached = false;
  /** When the cues played in the last second were played (ms). */
  let recentSounds: number[] = [];
  // Known once the init payload is; a game can't finish before it gets init.
  let maxTries: number | null = null;
  const payload = Promise.resolve(init).then((p) => {
    maxTries = p.maxTries;
    return p;
  });
  payload.catch(() => {});

  const onMessage = (event: MessageEvent) => {
    // Only trust messages from this iframe's window. The sandboxed game has an
    // opaque origin ("null"), so the source check is the identity check.
    if (!frame.contentWindow || event.source !== frame.contentWindow) return;
    const msg = unwrap(event.data);
    if (!msg) return;

    switch (msg.type) {
      case "ready": {
        const target = frame.contentWindow;
        payload.then(
          (p) => {
            if (detached) return;
            target.postMessage(wrap({ type: "init", ...p }), "*");
            handlers.onReady?.();
          },
          () => {
            if (!detached) handlers.onError?.("Could not start the game.");
          },
        );
        break;
      }
      case "state": {
        let size = 0;
        try {
          size = JSON.stringify(msg.state)?.length ?? 0;
        } catch {
          return;
        }
        if (size <= MAX_STATE_LENGTH) handlers.onState?.(msg.state);
        break;
      }
      case "guess": {
        const parsed = parseGuess(msg, maxTries ?? undefined);
        if (!parsed) return;
        if (parsed.meta) handlers.onGuess?.(parsed.tries, parsed.meta);
        else handlers.onGuess?.(parsed.tries);
        break;
      }
      case "complete": {
        if (completed || maxTries === null) return;
        const result = parseCompleteResult(msg, maxTries, { ladder: true });
        if (!result) {
          handlers.onError?.("Game sent an invalid result.");
          return;
        }
        completed = true;
        handlers.onComplete(result);
        break;
      }
      case "error":
        handlers.onError?.(typeof msg.message === "string" ? msg.message.slice(0, 200) : "Unknown error");
        break;
      case "size":
        if (finite(msg.height) && msg.height > 0) handlers.onSize?.(Math.min(MAX_FRAME_HEIGHT, Math.ceil(msg.height)));
        break;
      case "scroll":
        if (finite(msg.by)) handlers.onScroll?.(Math.max(-MAX_FRAME_HEIGHT, Math.min(MAX_FRAME_HEIGHT, Math.round(msg.by))));
        break;
      case "sound": {
        if (!isSoundCue(msg.cue)) return;
        const now = Date.now();
        recentSounds = recentSounds.filter((t) => now - t < 1000);
        if (recentSounds.length >= MAX_SOUNDS_PER_SECOND) return;
        recentSounds.push(now);
        handlers.onSound?.(msg.cue);
        break;
      }
      case "music":
        if (msg.mode === "on" || msg.mode === "off") handlers.onMusic?.(msg.mode);
        break;
      case "field":
        handlers.onField?.(parseFieldSpans(msg));
        break;
    }
  };

  listenOn.addEventListener("message", onMessage);
  return () => {
    detached = true;
    listenOn.removeEventListener("message", onMessage);
  };
}
