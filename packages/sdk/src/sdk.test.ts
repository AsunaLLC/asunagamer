import { describe, expect, it, vi } from "vitest";
import { connectToHost } from "./game";
import { attachGame, parseCompleteResult, parseGuess } from "./host";
import { MAX_HOST_FONT_BYTES, MAX_SCORE_LABEL_LENGTH, PROTOCOL, unwrap, wrap } from "./protocol";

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

  it("forwards optional livesLeft metadata on reportGuess and ignores malformed guess messages", async () => {
    const { host, game } = fakeWindows();
    const onGuess = vi.fn();
    attachGame({ contentWindow: game as unknown as Window }, init, { onComplete: vi.fn(), onGuess }, host);

    const { client } = await connectToHost(game as unknown as Window);
    client.reportGuess(4, { livesLeft: null });
    client.reportGuess(5, { livesLeft: 2 });
    client.reportGuess(2, { livesLeft: -1 }); // invalid, ignored
    client.reportGuess(2, { livesLeft: 99 }); // > maxTries, ignored
    await new Promise((r) => setTimeout(r, 0));

    expect(onGuess).toHaveBeenCalledTimes(2);
    expect(onGuess).toHaveBeenNthCalledWith(1, 4, { livesLeft: null });
    expect(onGuess).toHaveBeenNthCalledWith(2, 5, { livesLeft: 2 });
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

  it("forwards optional scoreLabel, score and perfect fields and rejects invalid ones", async () => {
    const { host, game } = fakeWindows();
    const onComplete = vi.fn();
    const onError = vi.fn();
    attachGame({ contentWindow: game as unknown as Window }, init, { onComplete, onError }, host);

    const { client } = await connectToHost(game as unknown as Window);
    client.complete({
      outcome: "won",
      tries: 3,
      shareBody: "🐾🐾🐾",
      scoreLabel: "3 shots · Purrfect!",
      score: 100,
      perfect: true,
    });
    await new Promise((r) => setTimeout(r, 0));

    expect(onError).not.toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledWith({
      outcome: "won",
      tries: 3,
      shareBody: "🐾🐾🐾",
      scoreLabel: "3 shots · Purrfect!",
      score: 100,
      perfect: true,
    });
  });

  it("reports an error when optional complete fields are invalid", async () => {
    const { host, game } = fakeWindows();
    const onComplete = vi.fn();
    const onError = vi.fn();
    attachGame({ contentWindow: game as unknown as Window }, init, { onComplete, onError }, host);

    const { client } = await connectToHost(game as unknown as Window);
    client.complete({ outcome: "won", tries: 1, shareBody: "", score: 101 });
    await new Promise((r) => setTimeout(r, 0));

    expect(onComplete).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith("Game sent an invalid result.");
  });

  it("waits for a pending init and ignores results that arrive before it", async () => {
    const { host, game } = fakeWindows();
    const onComplete = vi.fn();
    const onReady = vi.fn();
    let release!: (value: typeof init) => void;
    const pending = new Promise<typeof init>((r) => (release = r));
    attachGame({ contentWindow: game as unknown as Window }, pending, { onComplete, onReady }, host);

    const connecting = connectToHost(game as unknown as Window);
    host.listeners.forEach((l) =>
      l({ data: wrap({ type: "complete", outcome: "won", tries: 1, shareBody: "" }), source: game } as unknown as MessageEvent),
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(game.postMessage).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();

    release(init);
    const { init: received } = await connecting;
    expect(received).toMatchObject(init);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("installs the host's fonts before connecting and keeps them out of init", async () => {
    const { host, game } = fakeWindows();
    const added: { family: string; descriptors: FontFaceDescriptors }[] = [];
    class FakeFontFace {
      constructor(
        readonly family: string,
        _data: ArrayBuffer,
        readonly descriptors: FontFaceDescriptors,
      ) {}
      load() {
        return Promise.resolve(this);
      }
    }
    Object.assign(game, {
      FontFace: FakeFontFace,
      document: { fonts: { add: (f: FakeFontFace) => added.push({ family: f.family, descriptors: f.descriptors }) } },
    });
    const fonts = [
      { family: "Purrhaps Nunito", data: new ArrayBuffer(8), weight: "200 1000" },
      { family: "Bad\"; } body { x", data: new ArrayBuffer(8) },
      { family: "Too Big", data: new ArrayBuffer(MAX_HOST_FONT_BYTES + 1) },
      { family: "Not Bytes", data: "AAAA" },
    ];
    attachGame({ contentWindow: game as unknown as Window }, { ...init, fonts } as typeof init, { onComplete: vi.fn() }, host);

    const { init: received } = await connectToHost(game as unknown as Window);
    expect(added).toEqual([{ family: "Purrhaps Nunito", descriptors: { display: "swap", weight: "200 1000" } }]);
    expect(received).not.toHaveProperty("fonts");
    expect(received).toMatchObject(init);
  });

  it("refuses to connect outside an iframe", async () => {
    const lonely = { parent: undefined as unknown } as { parent: unknown };
    lonely.parent = lonely;
    await expect(connectToHost(lonely as unknown as Window)).rejects.toThrow(/inside the host/);
  });
});

describe("parseCompleteResult", () => {
  it("validates outcome, tries and share body (legacy v1 payloads)", () => {
    expect(parseCompleteResult({ outcome: "won", tries: 3, shareBody: "" }, 6)).toEqual({
      outcome: "won",
      tries: 3,
      shareBody: "",
    });
    expect(parseCompleteResult({ outcome: "draw", tries: 3, shareBody: "" }, 6)).toBeNull();
    expect(parseCompleteResult({ outcome: "won", tries: 7, shareBody: "" }, 6)).toBeNull();
    expect(parseCompleteResult({ outcome: "won", tries: 1, shareBody: "x".repeat(10_000) }, 6)).toBeNull();
  });

  it("validates optional scoreLabel, score and perfect fields", () => {
    const base = { outcome: "won", tries: 2, shareBody: "🟪" };

    expect(
      parseCompleteResult(
        { ...base, scoreLabel: "91.4% accuracy", score: 91, perfect: false },
        6,
      ),
    ).toEqual({
      ...base,
      scoreLabel: "91.4% accuracy",
      score: 91,
      perfect: false,
    });

    // Boundary values: score 0 and 100, label at exact max length.
    const maxLabel = "a".repeat(MAX_SCORE_LABEL_LENGTH);
    expect(parseCompleteResult({ ...base, scoreLabel: maxLabel, score: 0, perfect: true }, 6)).toEqual({
      ...base,
      scoreLabel: maxLabel,
      score: 0,
      perfect: true,
    });
    expect(parseCompleteResult({ ...base, score: 100 }, 6)).toEqual({ ...base, score: 100 });
    expect(parseCompleteResult({ ...base, scoreLabel: "  trimmed  " }, 6)).toEqual({
      ...base,
      scoreLabel: "trimmed",
    });

    // Invalid scoreLabel: non-string, empty, whitespace-only, multiline, too long, or contains emoji.
    expect(parseCompleteResult({ ...base, scoreLabel: 123 }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, scoreLabel: null }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, scoreLabel: "" }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, scoreLabel: "   " }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, scoreLabel: "line 1\nline 2" }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, scoreLabel: "line 1\rline 2" }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, scoreLabel: "a".repeat(MAX_SCORE_LABEL_LENGTH + 1) }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, scoreLabel: "3 shots 🐾" }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, scoreLabel: "⚖️ 2 weighings" }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, scoreLabel: "1️⃣ try" }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, scoreLabel: "🇺🇸 win" }, 6)).toBeNull();

    // Invalid score: non-number, float, NaN, out of 0..100.
    expect(parseCompleteResult({ ...base, score: "80" }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, score: null }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, score: 85.5 }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, score: Number.NaN }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, score: Number.POSITIVE_INFINITY }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, score: -1 }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, score: 101 }, 6)).toBeNull();

    // Invalid perfect: non-boolean.
    expect(parseCompleteResult({ ...base, perfect: "yes" }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, perfect: 1 }, 6)).toBeNull();
    expect(parseCompleteResult({ ...base, perfect: null }, 6)).toBeNull();
  });
});

describe("parseGuess", () => {
  it("accepts legacy tries-only payloads and optional livesLeft metadata", () => {
    expect(parseGuess({ tries: 2 }, 6)).toEqual({ tries: 2 });
    expect(parseGuess({ tries: 4, livesLeft: null }, 6)).toEqual({ tries: 4, meta: { livesLeft: null } });
    expect(parseGuess({ tries: 3, livesLeft: 0 }, 6)).toEqual({ tries: 3, meta: { livesLeft: 0 } });
    expect(parseGuess({ tries: 3, livesLeft: 6 }, 6)).toEqual({ tries: 3, meta: { livesLeft: 6 } });
  });

  it("rejects non-integer tries or invalid livesLeft values", () => {
    expect(parseGuess({ tries: 1.5 }, 6)).toBeNull();
    expect(parseGuess({ tries: "1" }, 6)).toBeNull();
    expect(parseGuess({ tries: 2, livesLeft: -1 }, 6)).toBeNull();
    expect(parseGuess({ tries: 2, livesLeft: 7 }, 6)).toBeNull();
    expect(parseGuess({ tries: 2, livesLeft: 1.5 }, 6)).toBeNull();
    expect(parseGuess({ tries: 2, livesLeft: "none" }, 6)).toBeNull();
    expect(parseGuess({ tries: 2, livesLeft: false }, 6)).toBeNull();
  });
});
