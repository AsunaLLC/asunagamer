/**
 * Game-side SDK. Import this inside a game bundle:
 *
 *   const { init, client } = await connectToHost<Puzzle, State>();
 *   client.saveState(state);
 *   client.reportGuess(tries);
 *   client.complete({ outcome: "won", tries, shareBody });
 */
import {
  type CompleteResult,
  type GameToHost,
  type GuessMeta,
  type HostFont,
  type InitMessage,
  MAX_HOST_FONT_BYTES,
  MAX_HOST_FONTS,
  unwrap,
  wrap,
} from "./protocol";

/** How long a game waits for the host's fonts to load before drawing anyway. */
const FONT_WAIT_MS = 1000;

function isHostFont(value: unknown): value is HostFont {
  if (typeof value !== "object" || value === null) return false;
  const { family, data, weight, style } = value as Record<string, unknown>;
  return (
    typeof family === "string" &&
    /^[A-Za-z0-9 _-]{1,64}$/.test(family) &&
    Object.prototype.toString.call(data) === "[object ArrayBuffer]" &&
    (data as ArrayBuffer).byteLength <= MAX_HOST_FONT_BYTES &&
    (weight === undefined || (typeof weight === "string" && /^[0-9]{1,4}(?: [0-9]{1,4})?$/.test(weight))) &&
    (style === undefined || style === "normal" || style === "italic")
  );
}

/** Register the host's fonts in the game document and wait (briefly) for them. */
async function installFonts(win: Window, fonts: unknown): Promise<void> {
  const Face = (win as Window & { FontFace?: typeof FontFace }).FontFace;
  const set = (win as Partial<Window>).document?.fonts;
  if (!Array.isArray(fonts) || !Face || !set) return;
  const loads: Promise<unknown>[] = [];
  for (const font of fonts.slice(0, MAX_HOST_FONTS)) {
    if (!isHostFont(font)) continue;
    try {
      const face = new Face(font.family, font.data, {
        display: "swap",
        ...(font.weight ? { weight: font.weight } : {}),
        ...(font.style ? { style: font.style } : {}),
      });
      set.add(face);
      loads.push(face.load());
    } catch {
      // A font the browser can't use just leaves the CSS fallback in place.
    }
  }
  if (loads.length === 0) return;
  await Promise.race([Promise.allSettled(loads), new Promise((r) => setTimeout(r, FONT_WAIT_MS))]);
}

export interface GameClient<S> {
  /** Persist state for this puzzle; it is passed back as `savedState` on reload. */
  saveState(state: S): void;
  /**
   * Report progress after each guess or round (used for analytics and Mewtex
   * reactions). Pass `{ livesLeft: null }` for games without lives, or
   * `{ livesLeft }` when remaining lives differ from `maxTries - tries`.
   */
  reportGuess(tries: number, meta?: GuessMeta): void;
  /** Report the final result. Call once. */
  complete(result: CompleteResult): void;
  /** Report a fatal error; the host shows a fallback. */
  reportError(message: string): void;
}

export interface Connection<P, S> {
  init: InitMessage<P, S>;
  client: GameClient<S>;
}

export function connectToHost<P = unknown, S = unknown>(
  win: Window = window,
): Promise<Connection<P, S>> {
  const parent = win.parent;
  if (!parent || parent === win) {
    return Promise.reject(new Error("Purrhaps games must run inside the host page."));
  }

  // Games run in an opaque-origin sandbox and cannot know the host origin,
  // so messages go to "*". Nothing secret is ever sent from game to host.
  const send = (message: GameToHost) => parent.postMessage(wrap(message), "*");

  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== parent) return;
      const msg = unwrap(event.data);
      if (msg?.type !== "init") return;
      win.removeEventListener("message", onMessage);
      const { fonts, ...init } = msg as unknown as InitMessage<P, S>;
      const client: GameClient<S> = {
        saveState: (state) => send({ type: "state", state }),
        reportGuess: (tries, meta) =>
          send(meta?.livesLeft !== undefined ? { type: "guess", tries, livesLeft: meta.livesLeft } : { type: "guess", tries }),
        complete: (result) => send({ type: "complete", ...result }),
        reportError: (message) => send({ type: "error", message }),
      };
      const done = () => resolve({ init, client });
      void installFonts(win, fonts).then(done, done);
    };
    win.addEventListener("message", onMessage);
    send({ type: "ready" });
  });
}
