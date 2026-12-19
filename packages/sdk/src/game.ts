/**
 * Game-side SDK. Import this inside a game bundle:
 *
 *   const { init, client } = await connectToHost<Puzzle, State>();
 *   client.saveState(state);
 *   client.reportGuess(tries);
 *   client.complete({ outcome: "won", tries, shareBody });
 *
 * Once connected, the game reports its content height on its own, and a host
 * that supports it makes the frame that tall: the host page scrolls, never the
 * frame. Code that scrolls (drag edge-scrolling, keeping something in view)
 * goes through `pageView`, `scrollPage` and `revealInPage`, which work either way.
 */
import {
  type CompleteResult,
  type GameToHost,
  type GuessMeta,
  type HostFont,
  type InitMessage,
  MAX_FRAME_HEIGHT,
  MAX_HOST_FONT_BYTES,
  MAX_HOST_FONTS,
  type MusicMode,
  parseSoundPrefs,
  parseViewport,
  type SoundCue,
  type SoundPrefs,
  unwrap,
  type ViewportInfo,
  wrap,
} from "./protocol";
import { fieldContextSpans, isTextField, revealDelta, type Span } from "./keyboard";
import { DIMENSIONS, METRIC, parseUnitPrefs, type UnitPrefs } from "./units";

export { SOUND_CUES, type MusicMode, type SoundCue, type SoundPrefs } from "./protocol";

const sameUnits = (a: UnitPrefs, b: UnitPrefs) => DIMENSIONS.every((d) => a[d] === b[d]);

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

/** The host's latest viewport, once it has said it sizes the frame to the game. */
let hosted: { win: Window; view: ViewportInfo; send: (message: GameToHost) => void } | null = null;
/** Shrinks the frame back to one screen and measures again (see `refitPage`); set once size reporting starts. */
let refit: ((win: Window) => void) | null = null;
const pageListeners = new Set<() => void>();

/** Expose the screen height to CSS: `var(--pp-viewport-height)` and `var(--pp-vh)` (1% of it). */
function applyViewport(win: Window, view: ViewportInfo) {
  const root = (win as Partial<Window>).document?.documentElement;
  root?.style.setProperty("--pp-viewport-height", `${view.height}px`);
  root?.style.setProperty("--pp-vh", `${view.height / 100}px`);
  applyKeyboard(win);
  for (const listener of pageListeners) listener();
}

/** A text field took focus from a touch: a phone keyboard is on its way (or the field still has focus after one closed). */
let touchTyping = false;

/**
 * The phone keyboard's state in CSS. While the player types on a phone,
 * `<html data-pp-keyboard="open">`, with `var(--pp-keyboard-height)` (what the
 * keyboard covers) and `var(--pp-visible-height)` (the screen it leaves): the
 * game compacts its layout under that attribute.
 *
 * It switches on with the tap that focuses a field, not when the keyboard
 * finishes opening, and off when the field loses focus, not when the keyboard
 * hides: so the layout changes only in answer to the player's own taps, and
 * never moves under them on its own (or counts as layout shift).
 */
function applyKeyboard(win: Window) {
  const root = (win as Partial<Window>).document?.documentElement;
  if (!root || typeof root.setAttribute !== "function") return;
  const keyboard = hosted?.win === win ? (hosted.view.keyboard ?? 0) : 0;
  const screen = hosted?.win === win ? hosted.view.height : win.innerHeight;
  const doc = win.document;
  // A field stays the frame's active element after a tap outside the frame closes the keyboard: focus has left the game.
  const focused = typeof doc.hasFocus !== "function" || doc.hasFocus();
  const typing = focused && isTextField(doc.activeElement) && (touchTyping || keyboard > 0);
  root.style.setProperty("--pp-keyboard-height", `${keyboard}px`);
  root.style.setProperty("--pp-visible-height", `${Math.max(0, screen - keyboard)}px`);
  if (typing) root.setAttribute("data-pp-keyboard", "open");
  else root.removeAttribute("data-pp-keyboard");
}

/** How long after a field loses focus the full layout comes back (well inside the tap's 500ms input window). */
const LEAVE_MS = 250;

/** Follow which text field has focus, and whether a touch put it there, for `applyKeyboard`. */
function trackTyping(win: Window) {
  const doc = (win as Partial<Window>).document;
  if (typeof doc?.addEventListener !== "function") return;
  /** The text field the player last touched (directly or through its label), and when. */
  let touched: { field: Element; at: number } | null = null;
  doc.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType === "mouse") return;
      const target = e.target as Element | null;
      const field = target?.closest?.("label")?.control ?? target;
      touched = isTextField(field) ? { field, at: Date.now() } : null;
    },
    { capture: true, passive: true },
  );
  // A field the game focused by itself brings the keyboard up when the player taps it. Not on
  // pointerdown: the layout must never move under a finger mid-tap, or the tap lands elsewhere.
  doc.addEventListener(
    "click",
    () => {
      if (touchTyping || !touched || touched.field !== doc.activeElement || Date.now() - touched.at > 1000) return;
      touchTyping = true;
      applyKeyboard(win);
    },
    { capture: true, passive: true },
  );
  let leaving: ReturnType<typeof setTimeout> | undefined;
  doc.addEventListener("focusin", (e) => {
    if (!isTextField(e.target as Element)) return;
    clearTimeout(leaving);
    // Only a field the player touched brings up the keyboard (a game focusing one by itself doesn't),
    // and a field focused again straight after (its Submit tap) keeps it.
    touchTyping ||= touched?.field === e.target && Date.now() - touched.at < 1000;
    applyKeyboard(win);
  });
  // Leaving the field restores the layout, a moment later: a Submit tap that puts focus straight back keeps it compact.
  doc.addEventListener("focusout", () => {
    clearTimeout(leaving);
    leaving = setTimeout(() => {
      if (doc.hasFocus() && isTextField(doc.activeElement)) return;
      touchTyping = false;
      applyKeyboard(win);
    }, LEAVE_MS);
  });
}

export interface PageView {
  /** The host page scrolls and the frame is as tall as the game; false when the frame itself scrolls. */
  hosted: boolean;
  /** The part of the game on screen, in this document's client px: from `top`, `height` px tall. */
  top: number;
  height: number;
  /** Screen height for the game: what "fits on one screen" means. */
  screen: number;
  /**
   * Grows by n when the host page scrolls by n (always 0 when the frame scrolls itself).
   * A pointer that holds still is at its last event's client y plus the change in `shift` since.
   */
  shift: number;
  /** How much of the screen a phone's on-screen keyboard covers, in px (0 when it is closed). */
  keyboard: number;
}

/** Where the game is on screen. Use it, not `window.innerHeight`/`scrollY`, for edge-scrolling and fit checks. */
export function pageView(win: Window = window): PageView {
  if (hosted && hosted.win === win) {
    const { view } = hosted;
    return { hosted: true, top: view.top - win.scrollY, height: view.bottom - view.top, screen: view.height, shift: view.scroll, keyboard: view.keyboard ?? 0 };
  }
  return { hosted: false, top: 0, height: win.innerHeight, screen: win.innerHeight, shift: 0, keyboard: 0 };
}

/** Scroll the page (the host's, or this frame's) by `by` px; negative scrolls up. */
export function scrollPage(by: number, win: Window = window): void {
  if (!Number.isFinite(by) || by === 0) return;
  if (hosted && hosted.win === win) hosted.send({ type: "scroll", by: Math.round(by) });
  else win.scrollBy(0, by);
}

/** Scroll as little as possible to bring client y `top`..`bottom` on screen (its top, if it can't all fit). */
export function revealInPage(top: number, bottom: number = top, win: Window = window, margin = 8): void {
  const view = pageView(win);
  scrollPage(revealDelta(top, bottom, view.top + margin, view.top + view.height - margin), win);
}

/**
 * Measure the game again from one screen high. The frame only ever grows to
 * fit; a layout sized from the frame itself (`100%`, `100vh`) would otherwise
 * keep the height a taller moment (like the how-to-play intro) gave it. The
 * intro calls this when it closes, and the SDK does when the screen changes.
 */
export function refitPage(win: Window = window): void {
  refit?.(win);
}

/** Call `listener` whenever the host's viewport changes (it scrolls or resizes). Returns an unsubscribe. */
export function onPageChange(listener: () => void): () => void {
  pageListeners.add(listener);
  return () => pageListeners.delete(listener);
}

/**
 * The height the game needs: the root box plus anything overflowing the body
 * (an absolutely positioned overlay, say). Fixed boxes sit on the screen, not
 * the page, so they don't count.
 */
function contentHeight(win: Window, doc: Document): number {
  let bottom = doc.documentElement.getBoundingClientRect().bottom;
  const body = doc.body;
  if (body) {
    bottom = Math.max(bottom, body.getBoundingClientRect().top + body.scrollHeight);
    for (const child of body.children) {
      if (win.getComputedStyle(child).position === "fixed") continue;
      bottom = Math.max(bottom, child.getBoundingClientRect().bottom);
    }
  }
  return Math.min(MAX_FRAME_HEIGHT, Math.ceil(bottom + win.scrollY));
}

/**
 * Tell the host where the focused text field and its buttons are, whenever
 * that changes, so it can keep them above the phone's keyboard. Returns a
 * function that reports again (after the layout moves).
 */
function reportField(win: Window, doc: Document, send: (message: GameToHost) => void): () => void {
  if (typeof doc.addEventListener !== "function") return () => {};
  let last = "null";
  const toPage = (span: Span): Span => ({ top: Math.max(0, span.top + win.scrollY), bottom: Math.max(0, span.bottom + win.scrollY) });
  const report = () => {
    const el = doc.activeElement;
    const spans = isTextField(el) ? fieldContextSpans(el) : null;
    const message: GameToHost = spans
      ? {
          type: "field",
          field: toPage(spans.field),
          ...(spans.group ? { group: toPage(spans.group) } : {}),
          ...(spans.context ? { context: toPage(spans.context) } : {}),
        }
      : { type: "field", field: null };
    const key = JSON.stringify(message);
    if (key === last) return;
    last = key;
    send(message);
  };
  doc.addEventListener("focusin", report);
  // Focus has not moved on yet during focusout.
  doc.addEventListener("focusout", () => setTimeout(report, 0));
  return report;
}

/** Tell the host the game's height whenever it changes, so it can size the frame to fit. */
function reportSize(win: Window, send: (message: GameToHost) => void) {
  const doc = (win as Partial<Window>).document;
  if (!doc?.documentElement || typeof win.requestAnimationFrame !== "function") return;
  const field = reportField(win, doc, send);
  let last = -1;
  let queued = false;
  /** A refit asked for a frame this tall: measurements wait until the host has applied it (or briefly, at most). */
  let shrinking: { height: number; until: number } | null = null;
  const measure = () => {
    queued = false;
    if (shrinking) {
      if (win.innerHeight > shrinking.height + 1 && Date.now() < shrinking.until) {
        schedule();
        return;
      }
      shrinking = null;
    }
    const height = contentHeight(win, doc);
    if (height > 0 && height !== last) {
      last = height;
      send({ type: "size", height });
    }
    field();
  };
  const schedule = () => {
    if (queued) return;
    queued = true;
    win.requestAnimationFrame(measure);
  };
  refit = (target) => {
    if (target !== win || !hosted || hosted.win !== win) return;
    const height = Math.ceil(hosted.view.height);
    if (win.innerHeight <= height + 1) return;
    // Measure again once the frame has shrunk, and always say so: the host holds the page's height until it hears.
    last = -1;
    shrinking = { height, until: Date.now() + 600 };
    send({ type: "size", height });
    schedule();
  };
  const Resize = (win as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
  if (Resize) {
    const resize = new Resize(schedule);
    resize.observe(doc.documentElement);
    if (doc.body) resize.observe(doc.body);
  }
  const Mutation = (win as Window & { MutationObserver?: typeof MutationObserver }).MutationObserver;
  if (Mutation) {
    new Mutation(schedule).observe(doc.body ?? doc.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
  }
  win.addEventListener("load", schedule);
  win.addEventListener("resize", schedule);
  doc.fonts?.addEventListener?.("loadingdone", schedule);
  schedule();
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

/** The player's units of measure, as the host last said. */
let units: UnitPrefs = METRIC;
const unitListeners = new Set<(units: UnitPrefs) => void>();

/** The player's units of measure right now (metric until the host says otherwise). */
export function currentUnits(): UnitPrefs {
  return units;
}

/** Call `listener` when the player changes their units of measure. Returns an unsubscribe. */
export function onUnitsChange(listener: (units: UnitPrefs) => void): () => void {
  unitListeners.add(listener);
  return () => unitListeners.delete(listener);
}

/** Sends to the host once connected; sounds asked for before that are dropped. */
let soundSend: ((message: GameToHost) => void) | null = null;
/** Open silences (the how-to-play demo): no cue reaches the host while any is open. */
let silences = 0;
let soundPrefs: SoundPrefs = { effects: true };
const soundListeners = new Set<(prefs: SoundPrefs) => void>();

/**
 * Ask the host to play a sound cue. Fire and forget: the host decides whether
 * and how it plays (the player may have sound off), and an old host ignores it.
 */
export function playSound(cue: SoundCue): void {
  if (silences > 0 || !soundSend) return;
  if (!pending) {
    pending = [];
    queueMicrotask(flushSounds);
  }
  pending.push(cue);
}

/** Cues that say how a move went. */
const VERDICTS: ReadonlySet<SoundCue> = new Set<SoundCue>(["correct", "close", "wrong"]);
/** Cues a verdict in the same moment stands in for: the tap that asked, and the try it cost. */
const UNDER_VERDICT: ReadonlySet<SoundCue> = new Set<SoundCue>(["select", "submit", "life-lost"]);
let pending: SoundCue[] | null = null;

/**
 * Send the cues asked for in one moment. When one of them says how the move
 * went, the tap and the spent try that came with it stay quiet, so a right
 * answer never sounds like a lost life.
 */
function flushSounds() {
  const cues = pending ?? [];
  pending = null;
  const verdict = cues.some((cue) => VERDICTS.has(cue));
  for (const cue of cues) {
    if (verdict && UNDER_VERDICT.has(cue)) continue;
    soundSend?.({ type: "sound", cue });
  }
}

/** Keep the game quiet until the returned function is called (e.g. while a demo plays itself). */
export function silenceSounds(): () => void {
  silences++;
  let open = true;
  return () => {
    if (!open) return;
    open = false;
    silences--;
  };
}

/** Whether the player has sound effects on. Only a game allowed its own audio needs this. */
export function soundEffectsOn(): boolean {
  return soundPrefs.effects;
}

/** Call `listener` when the player switches sound effects on or off. Returns an unsubscribe. */
export function onSoundChange(listener: (prefs: SoundPrefs) => void): () => void {
  soundListeners.add(listener);
  return () => soundListeners.delete(listener);
}

/** Ask the host to pause ("off") or resume ("on") its background music, e.g. while a rhythm game plays its own. */
export function setHostMusic(mode: MusicMode): void {
  soundSend?.({ type: "music", mode });
}

export interface Connection<P, S> {
  /** `units` is always set: the host's, or metric. */
  init: InitMessage<P, S> & { units: UnitPrefs };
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
    let started = false;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== parent) return;
      const msg = unwrap(event.data);
      if (msg?.type === "viewport") {
        const view = parseViewport(msg);
        if (view && hosted?.win === win) {
          const resized = view.height !== hosted.view.height;
          hosted.view = view;
          applyViewport(win, view);
          if (resized) refitPage(win);
        }
        return;
      }
      if (msg?.type === "units") {
        const next = parseUnitPrefs(msg.units);
        if (!next || !started || sameUnits(next, units)) return;
        units = next;
        for (const listener of unitListeners) listener(units);
        return;
      }
      if (msg?.type === "sound") {
        const next = parseSoundPrefs(msg);
        if (!next || !started || next.effects === soundPrefs.effects) return;
        soundPrefs = next;
        for (const listener of soundListeners) listener(soundPrefs);
        return;
      }
      if (msg?.type !== "init" || started) return;
      started = true;
      const { fonts, viewport, units: sent, sound, ...rest } = msg as unknown as InitMessage<P, S>;
      units = parseUnitPrefs(sent) ?? METRIC;
      soundPrefs = parseSoundPrefs(sound) ?? { effects: true };
      soundSend = send;
      const init = { ...rest, units };
      const view = parseViewport(viewport);
      if (view) {
        hosted = { win, view, send };
        trackTyping(win);
        applyViewport(win, view);
      }
      const client: GameClient<S> = {
        saveState: (state) => send({ type: "state", state }),
        reportGuess: (tries, meta) =>
          send(meta?.livesLeft !== undefined ? { type: "guess", tries, livesLeft: meta.livesLeft } : { type: "guess", tries }),
        complete: (result) => send({ type: "complete", ...result }),
        reportError: (message) => send({ type: "error", message }),
      };
      const done = () => {
        reportSize(win, send);
        resolve({ init, client });
      };
      void installFonts(win, fonts).then(done, done);
    };
    win.addEventListener("message", onMessage);
    send({ type: "ready" });
  });
}
