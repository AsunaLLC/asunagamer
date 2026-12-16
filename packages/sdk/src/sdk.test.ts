import { describe, expect, it, vi } from "vitest";
import { connectToHost } from "./game";
import { attachGame, parseCompleteResult } from "./host";
import { PROTOCOL, unwrap, wrap } from "./protocol";

/** Minimal fake of a window pair, enough for postMessage round-trips. */
function fakeWindows() {
  type Listener = (e: MessageEvent) => void;
  const make = () => {
    const listeners = new Set<Listener>();
    return {
      listeners,
      addEventListener: (_t: "message", l: Listener) => listeners.add(l),
      removeEventListener: (_t: "message", l: Listener) => listeners.delete(l),
      postMessage: vi.fn(),
      parent: undefined as unknown,
    };
  };
  const host = make();
  const game = make();
  game.parent = host;
  host.parent = host;
  // Deliver asynchronously, like the real thing.
  game.postMessage.mockImplementation((data: unknown) =>
    queueMicrotask(() => game.listeners.forEach((l) => l({ data, source: host } as unknown as MessageEvent))),
  );
  host.postMessage.mockImplementation((data: unknown) =>
    queueMicrotask(() => host.listeners.forEach((l) => l({ data, source: game } as unknown as MessageEvent))),
  );
  return { host, game };
}

const init = { puzzleNumber: 4, maxTries: 6, puzzle: { answer: "crane" }, savedState: null };

describe("protocol", () => {
  it("wraps and unwraps envelopes and ignores foreign messages", () => {
    expect(unwrap(wrap({ type: "ready" }))).toEqual({ type: "ready" });
    expect(unwrap({ protocol: PROTOCOL, version: 99, message: { type: "ready" } })).toBeNull();
    expect(unwrap({ type: "ready" })).toBeNull();
    expect(unwrap("hello")).toBeNull();
  });
});

describe("host <-> game handshake", () => {
  it("delivers init on ready and forwards state, guesses and completion", async () => {
    const { host, game } = fakeWindows();
    const onComplete = vi.fn();
    const onState = vi.fn();
    const onGuess = vi.fn();
    attachGame({ contentWindow: game as unknown as Window }, init, { onComplete, onState, onGuess }, host);

    const { init: received, client } = await connectToHost(game as unknown as Window);
    expect(received).toMatchObject({ type: "init", ...init });

    client.saveState({ guesses: ["slate"] });
    client.reportGuess(1);
    client.complete({ outcome: "won", tries: 2, shareBody: "🟦" });
    client.complete({ outcome: "lost", tries: 6, shareBody: "" }); // ignored
    await new Promise((r) => setTimeout(r, 0));

    expect(onState).toHaveBeenCalledWith({ guesses: ["slate"] });
    expect(onGuess).toHaveBeenCalledWith(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith({ outcome: "won", tries: 2, shareBody: "🟦" });
  });

  it("ignores messages from other windows", async () => {
    const { host, game } = fakeWindows();
    const onComplete = vi.fn();
    attachGame({ contentWindow: game as unknown as Window }, init, { onComplete }, host);
    host.listeners.forEach((l) =>
      l({ data: wrap({ type: "complete", outcome: "won", tries: 1, shareBody: "" }), source: {} } as MessageEvent),
    );
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("refuses to connect outside an iframe", async () => {
    const lonely = { parent: undefined as unknown } as { parent: unknown };
    lonely.parent = lonely;
    await expect(connectToHost(lonely as unknown as Window)).rejects.toThrow(/inside the host/);
  });
});

describe("parseCompleteResult", () => {
  it("validates outcome, tries and share body", () => {
    expect(parseCompleteResult({ outcome: "won", tries: 3, shareBody: "" }, 6)).toEqual({
      outcome: "won",
      tries: 3,
      shareBody: "",
    });
    expect(parseCompleteResult({ outcome: "draw", tries: 3, shareBody: "" }, 6)).toBeNull();
    expect(parseCompleteResult({ outcome: "won", tries: 7, shareBody: "" }, 6)).toBeNull();
    expect(parseCompleteResult({ outcome: "won", tries: 1, shareBody: "x".repeat(10_000) }, 6)).toBeNull();
  });
});
