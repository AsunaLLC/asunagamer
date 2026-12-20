import { describe, expect, it, vi } from "vitest";
import {
  connectToHost,
  currentUnits,
  onSoundChange,
  onUnitsChange,
  pageView,
  playSound,
  refitPage,
  revealInPage,
  scrollPage,
  setHostMusic,
  silenceSounds,
  soundEffectsOn,
} from "./game";
import { attachGame, parseCompleteResult, parseGuess, postSound, postUnits, postViewport } from "./host";
import { revealDelta, spanToReveal } from "./keyboard";
import { IMPERIAL, METRIC, UK } from "./units";
import {
  isSoundCue,
  MAX_FRAME_HEIGHT,
  MAX_HOST_FONT_BYTES,
  MAX_SCORE_LABEL_LENGTH,
  MAX_SOUNDS_PER_SECOND,
  PROTOCOL,
  SOUND_CUES,
  unwrap,
  wrap,
} from "./protocol";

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

  it("rejects a result that breaks the score ladder (a loss scoring above 0)", async () => {
    const { host, game } = fakeWindows();
    const onComplete = vi.fn();
    const onError = vi.fn();
    attachGame({ contentWindow: game as unknown as Window }, init, { onComplete, onError }, host);

    const { client } = await connectToHost(game as unknown as Window);
    client.complete({ outcome: "lost", tries: 1, shareBody: "", score: 25 });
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

  it("hands games the player's units, metric when the host sends none, and follows changes", async () => {
    const plain = fakeWindows();
    attachGame({ contentWindow: plain.game as unknown as Window }, init, { onComplete: vi.fn() }, plain.host);
    expect((await connectToHost(plain.game as unknown as Window)).init.units).toEqual(METRIC);

    const { host, game } = fakeWindows();
    const frame = { contentWindow: game as unknown as Window };
    attachGame(frame, { ...init, units: UK }, { onComplete: vi.fn() }, host);
    const { init: received } = await connectToHost(game as unknown as Window);
    expect(received.units).toEqual(UK);

    const heard = vi.fn();
    const stop = onUnitsChange(heard);
    postUnits(frame, IMPERIAL);
    postUnits(frame, IMPERIAL); // unchanged: no second call
    game.postMessage(wrap({ type: "units", units: { length: "furlongs" } }), "*"); // malformed: ignored
    await new Promise((r) => setTimeout(r, 0));
    expect(heard.mock.calls).toEqual([[IMPERIAL]]);
    expect(currentUnits()).toEqual(IMPERIAL);
    stop();
  });

  it("forwards known sound cues, drops unknown ones and caps the rate", async () => {
    const { host, game } = fakeWindows();
    const onSound = vi.fn();
    const onMusic = vi.fn();
    attachGame({ contentWindow: game as unknown as Window }, init, { onComplete: vi.fn(), onSound, onMusic }, host);
    await connectToHost(game as unknown as Window);

    playSound("correct");
    host.postMessage(wrap({ type: "sound", cue: "airhorn" }), "*"); // not on the list: ignored
    host.postMessage(wrap({ type: "music", mode: "loud" }), "*"); // ignored
    setHostMusic("off");
    const release = silenceSounds();
    playSound("wrong"); // silenced: never sent
    release();
    release(); // a second release changes nothing
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < MAX_SOUNDS_PER_SECOND + 5; i++) playSound("select");
    await new Promise((r) => setTimeout(r, 0));

    expect(onSound.mock.calls[0]).toEqual(["correct"]);
    expect(onSound).toHaveBeenCalledTimes(MAX_SOUNDS_PER_SECOND);
    expect(onSound.mock.calls.flat()).not.toContain("wrong");
    expect(onMusic.mock.calls).toEqual([["off"]]);
  });

  it("tells a game whether sound effects are on, on by default, and follows changes", async () => {
    const { host, game } = fakeWindows();
    const frame = { contentWindow: game as unknown as Window };
    attachGame(frame, { ...init, sound: { effects: false } }, { onComplete: vi.fn() }, host);
    const { init: received } = await connectToHost(game as unknown as Window);
    expect(received).not.toHaveProperty("sound");
    expect(soundEffectsOn()).toBe(false);

    const heard = vi.fn();
    const stop = onSoundChange(heard);
    postSound(frame, { effects: true });
    postSound(frame, { effects: true }); // unchanged: no second call
    game.postMessage(wrap({ type: "sound", effects: "yes" }), "*"); // malformed: ignored
    await new Promise((r) => setTimeout(r, 0));
    expect(heard.mock.calls).toEqual([[{ effects: true }]]);
    expect(soundEffectsOn()).toBe(true);
    stop();
  });

  it("lets a verdict stand in for the tap and the spent try that came with it", async () => {
    const { host, game } = fakeWindows();
    const onSound = vi.fn();
    attachGame({ contentWindow: game as unknown as Window }, init, { onComplete: vi.fn(), onSound }, host);
    await connectToHost(game as unknown as Window);

    playSound("select");
    playSound("life-lost");
    playSound("correct");
    await new Promise((r) => setTimeout(r, 0));
    playSound("select");
    playSound("life-lost");
    await new Promise((r) => setTimeout(r, 0));
    expect(onSound.mock.calls).toEqual([["correct"], ["select"], ["life-lost"]]);
  });

  it("names a closed list of cues", () => {
    expect(SOUND_CUES).toContain("life-lost");
    expect(isSoundCue("drop")).toBe(true);
    expect(isSoundCue("toString")).toBe(false);
    expect(isSoundCue(3)).toBe(false);
  });

  it("lets a game scroll the host page once the host sends a viewport, and keeps it out of init", async () => {
    const { host, game } = fakeWindows();
    const scrollBy = vi.fn();
    Object.assign(game, { scrollY: 0, innerHeight: 9999, scrollBy });
    const onScroll = vi.fn();
    const frame = { contentWindow: game as unknown as Window };
    const viewport = { height: 500, top: 0, bottom: 500, scroll: -60 };
    attachGame(frame, { ...init, viewport }, { onComplete: vi.fn(), onScroll }, host);

    const { init: received } = await connectToHost(game as unknown as Window);
    expect(received).not.toHaveProperty("viewport");
    const win = game as unknown as Window;
    expect(pageView(win)).toEqual({ hosted: true, top: 0, height: 500, screen: 500, shift: -60, keyboard: 0 });

    // The player scrolled the page: 120px of the game are above the screen, and its bars leave 440px.
    postViewport(frame, { height: 500, top: 120, bottom: 560, scroll: 120 });
    postViewport(frame, { height: 500, top: 900, bottom: 100, scroll: 0 }); // bottom above top: ignored
    postViewport(frame, { height: 500, top: 0, bottom: 10, scroll: Number.NaN });
    await new Promise((r) => setTimeout(r, 0));
    expect(pageView(win)).toEqual({ hosted: true, top: 120, height: 440, screen: 500, shift: 120, keyboard: 0 });

    scrollPage(-30.4, win);
    revealInPage(700, 760, win); // below the screen: scroll just far enough
    revealInPage(200, 260, win); // already on screen
    await new Promise((r) => setTimeout(r, 0));
    expect(onScroll.mock.calls).toEqual([[-30], [208]]);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("asks for a one-screen frame on refit, then reports the game's real height", async () => {
    const { host, game } = fakeWindows();
    const frames: (() => void)[] = [];
    Object.assign(game, {
      scrollY: 0,
      innerHeight: 900,
      addEventListener: (type: string, l: (e: MessageEvent) => void) => type === "message" && game.listeners.add(l),
      requestAnimationFrame: (f: () => void) => frames.push(f),
      getComputedStyle: () => ({ position: "static" }),
      document: { documentElement: { style: { setProperty: vi.fn() }, getBoundingClientRect: () => ({ bottom: 900 }) }, body: null },
    });
    const onSize = vi.fn();
    const frame = { contentWindow: game as unknown as Window };
    attachGame(frame, { ...init, viewport: { height: 500, top: 0, bottom: 500, scroll: -60 } }, { onComplete: vi.fn(), onSize }, host);
    await connectToHost(game as unknown as Window);
    const flush = async () => {
      for (const f of frames.splice(0)) f();
      await new Promise((r) => setTimeout(r, 0));
    };
    await flush();
    expect(onSize.mock.calls).toEqual([[900]]);

    refitPage(game as unknown as Window);
    await flush(); // the host hasn't shrunk the frame yet: nothing stale is reported
    expect(onSize.mock.calls).toEqual([[900], [500]]);
    Object.assign(game, { innerHeight: 500 });
    (game as unknown as { document: { documentElement: { getBoundingClientRect: () => { bottom: number } } } })
      .document.documentElement.getBoundingClientRect = () => ({ bottom: 640 });
    await flush();
    expect(onSize.mock.calls).toEqual([[900], [500], [640]]);

    // A game exactly one screen tall still says so after a refit: the host holds the page's height until it hears.
    Object.assign(game, { innerHeight: 640 });
    (game as unknown as { document: { documentElement: { getBoundingClientRect: () => { bottom: number } } } })
      .document.documentElement.getBoundingClientRect = () => ({ bottom: 500 });
    refitPage(game as unknown as Window);
    Object.assign(game, { innerHeight: 500 });
    await flush();
    expect(onSize.mock.calls.slice(3)).toEqual([[500], [500]]);
  });

  it("scrolls the frame itself under a host that doesn't size it", async () => {
    const { host, game } = fakeWindows();
    const scrollBy = vi.fn();
    Object.assign(game, { scrollY: 40, innerHeight: 600, scrollBy });
    attachGame({ contentWindow: game as unknown as Window }, init, { onComplete: vi.fn() }, host);
    await connectToHost(game as unknown as Window);
    const win = game as unknown as Window;
    expect(pageView(win)).toEqual({ hosted: false, top: 0, height: 600, screen: 600, shift: 0, keyboard: 0 });
    scrollPage(16, win);
    expect(scrollBy).toHaveBeenCalledWith(0, 16);
  });

  it("validates size and scroll requests before the host sees them", () => {
    const { host, game } = fakeWindows();
    const onSize = vi.fn();
    const onScroll = vi.fn();
    attachGame({ contentWindow: game as unknown as Window }, init, { onComplete: vi.fn(), onSize, onScroll }, host);
    const send = (message: object) =>
      host.listeners.forEach((l) => l({ data: wrap(message), source: game } as unknown as MessageEvent));
    for (const height of [812.2, 1e9, 0, -5, Number.NaN, "900", null]) send({ type: "size", height });
    for (const by of [-14.6, 1e9, -1e9, Number.POSITIVE_INFINITY, "10"]) send({ type: "scroll", by });
    expect(onSize.mock.calls).toEqual([[813], [MAX_FRAME_HEIGHT]]);
    expect(onScroll.mock.calls).toEqual([[-15], [MAX_FRAME_HEIGHT], [-MAX_FRAME_HEIGHT]]);
  });

  it("marks the game's page while a phone keyboard is open, for a compact layout", async () => {
    const { host, game } = fakeWindows();
    const attrs = new Map<string, string>();
    const vars = new Map<string, string>();
    const field = { tagName: "INPUT", type: "text", getAttribute: () => null };
    Object.assign(game, {
      scrollY: 0,
      innerHeight: 9999,
      document: {
        activeElement: null as unknown,
        documentElement: {
          style: { setProperty: (k: string, v: string) => vars.set(k, v) },
          setAttribute: (k: string, v: string) => attrs.set(k, v),
          removeAttribute: (k: string) => attrs.delete(k),
        },
      },
    });
    const frame = { contentWindow: game as unknown as Window };
    attachGame(frame, { ...init, viewport: { height: 800, top: 0, bottom: 800, scroll: 0 } }, { onComplete: vi.fn() }, host);
    await connectToHost(game as unknown as Window);
    expect(attrs.has("data-pp-keyboard")).toBe(false);

    // A keyboard with no field of the game's focused is not the game's to compact for.
    postViewport(frame, { height: 800, top: 0, bottom: 500, scroll: 0, keyboard: 300 });
    await new Promise((r) => setTimeout(r, 0));
    expect(attrs.has("data-pp-keyboard")).toBe(false);

    (game as unknown as { document: { activeElement: unknown } }).document.activeElement = field;
    postViewport(frame, { height: 800, top: 0, bottom: 520, scroll: 0, keyboard: 300 });
    await new Promise((r) => setTimeout(r, 0));
    expect(attrs.get("data-pp-keyboard")).toBe("open");
    expect(vars.get("--pp-visible-height")).toBe("500px");
    expect(pageView(game as unknown as Window).keyboard).toBe(300);

    postViewport(frame, { height: 800, top: 0, bottom: 800, scroll: 0, keyboard: -5 }); // malformed: ignored
    postViewport(frame, { height: 800, top: 0, bottom: 800, scroll: 0 });
    await new Promise((r) => setTimeout(r, 0));
    expect(attrs.has("data-pp-keyboard")).toBe(false);
    expect(vars.get("--pp-visible-height")).toBe("800px");
  });

  it("validates a game's focused field before the host sees it", () => {
    const { host, game } = fakeWindows();
    const onField = vi.fn();
    attachGame({ contentWindow: game as unknown as Window }, init, { onComplete: vi.fn(), onField }, host);
    const send = (message: object) =>
      host.listeners.forEach((l) => l({ data: wrap({ type: "field", ...message }), source: game } as unknown as MessageEvent));
    send({ field: { top: 400, bottom: 444 }, group: { top: 400, bottom: 500 } });
    send({ field: { top: 400, bottom: 444 } });
    send({ field: { top: 400, bottom: 444 }, context: { top: 120, bottom: 444 } });
    send({ field: null });
    send({ field: { top: 444, bottom: 400 } });
    send({ field: { top: 400, bottom: 444 }, group: { top: -1, bottom: 1e9 } });
    send({ field: { top: "400", bottom: 444 } });
    expect(onField.mock.calls).toEqual([
      [{ field: { top: 400, bottom: 444 }, group: { top: 400, bottom: 500 } }],
      [{ field: { top: 400, bottom: 444 } }],
      [{ field: { top: 400, bottom: 444 }, context: { top: 120, bottom: 444 } }],
      [null],
      [null],
      [null],
      [null],
    ]);
  });

  it("refuses to connect outside an iframe", async () => {
    const lonely = { parent: undefined as unknown } as { parent: unknown };
    lonely.parent = lonely;
    await expect(connectToHost(lonely as unknown as Window)).rejects.toThrow(/inside the host/);
  });
});

describe("parseCompleteResult", () => {
  it("keeps continues only on a loss, and refuses a non-boolean one", () => {
    const lost = { outcome: "lost", tries: 6, shareBody: "", score: 0 };
    expect(parseCompleteResult({ ...lost, continues: true }, 6)).toEqual({ ...lost, continues: true });
    expect(parseCompleteResult({ ...lost, continues: false }, 6)).toEqual(lost);
    expect(parseCompleteResult({ outcome: "won", tries: 3, shareBody: "", continues: true }, 6)).toEqual({ outcome: "won", tries: 3, shareBody: "" });
    expect(parseCompleteResult({ ...lost, continues: "yes" }, 6)).toBeNull();
  });

  it("enforces the score ladder when asked: a loss is 0, a scored win is 1 or more", () => {
    const ladder = { ladder: true };
    const lost = { outcome: "lost", tries: 6, shareBody: "" };
    const won = { outcome: "won", tries: 3, shareBody: "" };
    expect(parseCompleteResult({ ...lost, score: 0, perfect: false }, 6, ladder)).toEqual({ ...lost, score: 0, perfect: false });
    expect(parseCompleteResult({ ...lost, score: 25 }, 6, ladder)).toBeNull();
    expect(parseCompleteResult({ ...lost, score: 0, perfect: true }, 6, ladder)).toBeNull();
    expect(parseCompleteResult({ ...won, score: 0 }, 6, ladder)).toBeNull();
    expect(parseCompleteResult({ ...won, score: 1 }, 6, ladder)).toEqual({ ...won, score: 1 });
    expect(parseCompleteResult(won, 6, ladder)).toEqual(won);
    // Saved results from before the ladder still load.
    expect(parseCompleteResult({ ...lost, score: 25 }, 6)).toEqual({ ...lost, score: 25 });
  });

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

describe("keyboard", () => {
  it("scrolls as little as possible to bring a stretch inside the visible band", () => {
    expect(revealDelta(100, 150, 50, 300)).toBe(0);
    expect(revealDelta(280, 340, 50, 300)).toBe(40);
    expect(revealDelta(20, 60, 50, 300)).toBe(-30);
    // Too tall to fit: its top goes to the top of the band.
    expect(revealDelta(100, 500, 50, 300)).toBe(50);
  });

  it("keeps the field's button in view when both fit, else just the field", () => {
    const spans = { field: { top: 400, bottom: 444 }, group: { top: 400, bottom: 520 } };
    expect(spanToReveal(spans, 200)).toEqual(spans.group);
    expect(spanToReveal(spans, 100)).toEqual(spans.field);
    expect(spanToReveal({ field: spans.field }, 200)).toEqual(spans.field);
  });

  it("keeps the clue above a field in view too, as much of it as fits", () => {
    const spans = { field: { top: 400, bottom: 444 }, group: { top: 400, bottom: 520 }, context: { top: 100, bottom: 520 } };
    expect(spanToReveal(spans, 450)).toEqual(spans.context);
    // Not all of it: the field and its button sit at the bottom, under as much clue as fits.
    expect(spanToReveal(spans, 300)).toEqual({ top: 220, bottom: 520 });
    expect(spanToReveal(spans, 100)).toEqual({ top: 344, bottom: 444 });
    expect(spanToReveal(spans, 40)).toEqual(spans.field);
  });
});
