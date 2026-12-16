/**
 * Game-side SDK. Import this inside a game bundle:
 *
 *   const { init, client } = await connectToHost<Puzzle, State>();
 *   client.saveState(state);
 *   client.reportGuess(tries);
 *   client.complete({ outcome: "won", tries, shareBody });
 */
import { type CompleteResult, type GameToHost, type InitMessage, unwrap, wrap } from "./protocol";

export interface GameClient<S> {
  /** Persist state for this puzzle; it is passed back as `savedState` on reload. */
  saveState(state: S): void;
  /** Report progress after each guess (used for analytics and UI). */
  reportGuess(tries: number): void;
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
    return Promise.reject(new Error("Daily Guesser games must run inside the host page."));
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
      const init = msg as unknown as InitMessage<P, S>;
      resolve({
        init,
        client: {
          saveState: (state) => send({ type: "state", state }),
          reportGuess: (tries) => send({ type: "guess", tries }),
          complete: (result) => send({ type: "complete", ...result }),
          reportError: (message) => send({ type: "error", message }),
        },
      });
    };
    win.addEventListener("message", onMessage);
    send({ type: "ready" });
  });
}
