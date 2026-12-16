/**
 * Host-side SDK. The host owns the daily schedule, persistence and stats;
 * the game only renders and scores. Every message from a game is untrusted
 * and validated here before it reaches the host's handlers.
 */
import {
  type CompleteResult,
  EMOJI_PATTERN,
  type InitMessage,
  MAX_SCORE_LABEL_LENGTH,
  MAX_SHARE_BODY_LENGTH,
  MAX_STATE_LENGTH,
  unwrap,
  wrap,
} from "./protocol";

export interface HostHandlers {
  onReady?(): void;
  onState?(state: unknown): void;
  onGuess?(tries: number): void;
  onComplete(result: CompleteResult): void;
  onError?(message: string): void;
}

export interface MessageSource {
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
  removeEventListener(type: "message", listener: (event: MessageEvent) => void): void;
}

/** Validate an untrusted `complete` message against the puzzle's rules. */
export function parseCompleteResult(msg: Record<string, unknown>, maxTries: number): CompleteResult | null {
  const { outcome, tries, shareBody, scoreLabel, score, perfect } = msg;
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

  return result;
}

/**
 * Wire a game iframe to the host. Sends `init` whenever the game says
 * `ready` (including after it reloads). Returns a function that detaches.
 */
export function attachGame(
  frame: { contentWindow: Pick<Window, "postMessage"> | null },
  init: Omit<InitMessage, "type">,
  handlers: HostHandlers,
  listenOn: MessageSource = window,
): () => void {
  let completed = false;

  const onMessage = (event: MessageEvent) => {
    // Only trust messages from this iframe's window. The sandboxed game has an
    // opaque origin ("null"), so the source check is the identity check.
    if (!frame.contentWindow || event.source !== frame.contentWindow) return;
    const msg = unwrap(event.data);
    if (!msg) return;

    switch (msg.type) {
      case "ready":
        frame.contentWindow.postMessage(wrap({ type: "init", ...init }), "*");
        handlers.onReady?.();
        break;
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
      case "guess":
        if (Number.isInteger(msg.tries)) handlers.onGuess?.(msg.tries as number);
        break;
      case "complete": {
        if (completed) return;
        const result = parseCompleteResult(msg, init.maxTries);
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
    }
  };

  listenOn.addEventListener("message", onMessage);
  return () => listenOn.removeEventListener("message", onMessage);
}
