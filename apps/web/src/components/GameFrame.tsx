"use client";

import type { CompleteResult, GuessMeta, HostFont, ViewportInfo } from "@purrhaps/sdk";
import { attachGame, postSound, postUnits, postViewport } from "@purrhaps/sdk/host";
import { keyboardInset } from "@purrhaps/sdk/keyboard";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { holdMusicForGame, nudgeAudio, playCue } from "@/lib/audio";
import { type PuzzleContext, track, trackError } from "@/lib/events";
import { hostFonts } from "@/lib/fonts";
import { forgetFrame, setFrameField } from "@/lib/keyboard";
import { screenEdges } from "@/lib/screen";
import { playerScrolling, scrollPageTo } from "@/lib/scrollGuard";
import { getSoundSettings, onSoundSettingsChange } from "@/lib/soundSettings";
import { currentUnitPrefs, onUnitPrefsChange } from "@/lib/units";
import { Mascot } from "./Mascot";
import { preloadResultArt } from "./OnDemand";

export interface GameFrameHandle {
  focus(): void;
}

interface Props {
  ref?: Ref<GameFrameHandle>;
  src: string;
  /** Shown over the frame until the game is up, e.g. "Loading today's puzzle…". */
  loadingLabel: string;
  /** The frame's accessible name. */
  frameTitle?: string;
  puzzleNumber: number;
  maxTries: number;
  puzzle: unknown;
  /** Read once when the game connects; the game owns its state afterwards. */
  savedState: unknown;
  /** Focus the game once it connects (default). Off when the results sheet already holds focus. */
  focusOnReady?: boolean;
  onState(state: unknown): void;
  onGuess?(tries: number, meta?: GuessMeta): void;
  onComplete(result: CompleteResult): void;
  onError(message: string): void;
  /** Which puzzle this is, for the anonymous usage events (lib/events.ts). */
  events?: PuzzleContext;
  /**
   * The frame has its height: the game reported its content height, or never
   * will (a second after it connected). Anything below the frame stays put from here.
   */
  onSettled?(): void;
}

/** A game that never reports its height has the screen-high frame this long after it connects. */
const SETTLE_FALLBACK_MS = 1000;
/** How long the slot keeps its height while a refit shrinks the frame, at most (see `refitPage`). */
const HOLD_MS = 600;

/** A game not ready by then is reported as stuck (it may still start later). */
const STUCK_MS = 15000;

/** Games get the host's font if it is ready by then; they never wait longer for it. */
const FONT_WAIT_MS = 1500;

/** Which part of the frame is on screen, in the game's px (see `ViewportInfo`). */
function viewportOf(frame: HTMLIFrameElement): ViewportInfo {
  const edges = screenEdges();
  const box = frame.getBoundingClientRect();
  const scroll = Math.round(edges.bar - box.top);
  const top = Math.min(box.height, Math.max(0, Math.round(edges.top - box.top)));
  const bottom = Math.min(box.height, Math.max(top, Math.round(edges.bottom - box.top)));
  // The keyboard is the game's while it has focus (not while a host dialog's field does).
  const keyboard = document.activeElement === frame ? keyboardInset(window) : 0;
  return keyboard ? { height: edges.screen, top, bottom, scroll, keyboard } : { height: edges.screen, top, bottom, scroll };
}

/**
 * Scroll the page by a game's request, but only as far as the game's own frame
 * reaches: a game can bring more of itself on screen, never move the host past it.
 * A request that arrives while the player is scrolling is dropped: theirs wins.
 */
function scrollFor(frame: HTMLIFrameElement, by: number) {
  if (playerScrolling()) return;
  const edges = screenEdges();
  const box = frame.getBoundingClientRect();
  const y = window.scrollY;
  let next = y + by;
  if (by > 0) next = Math.min(next, Math.max(y, y + box.bottom - edges.bottom));
  else next = Math.max(next, Math.min(y, y + box.top - edges.top));
  if (next !== y) scrollPageTo(next);
}

/**
 * Mewtex compiling the game. Fills the same box as the game frame, so the
 * page never jumps between "loading the manifest", "loading the game" and
 * the game itself.
 */
export function GameLoader({ label }: { label: string }) {
  return (
    <div className="game-loading" role="status">
      <Mascot mood="napping" className="game-loading-mascot" />
      <p>{label}</p>
    </div>
  );
}

/**
 * Hosts one game bundle in a sandboxed iframe. `allow-scripts` WITHOUT
 * `allow-same-origin` gives the game an opaque origin: it cannot read the
 * host's storage, cookies or DOM, even when served from the same site.
 *
 * The frame is as tall as the game says it is (at least a screen), so the
 * page scrolls, not the frame. A game that never says keeps a screen-high
 * frame and scrolls inside it.
 */
export function GameFrame({ ref, src, loadingLabel, frameTitle = "Daily puzzle", ...props }: Props) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [connected, setConnected] = useState(false);
  /** The game's content height, once it reports one. */
  const [content, setContent] = useState<number | null>(null);
  const [screen, setScreen] = useState<number | null>(null);
  /**
   * While the frame shrinks for the game to measure itself again, the slot
   * keeps its height, so the page under the player never gets shorter (which
   * would pull a scrolled-down page back up) unless the game really did.
   */
  const [hold, setHold] = useState<number | null>(null);
  const frameHeight = useRef<number | null>(null);

  useImperativeHandle(ref, () => ({ focus: () => frameRef.current?.focus({ preventScroll: true }) }), []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    setConnected(false);
    setContent(null);
    setHold(null);
    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    let live = false;
    let last = "";
    let pending = 0;
    // Keep the frame a screen tall, and tell the game which part of it is on screen.
    const sync = () => {
      pending = 0;
      setScreen(screenEdges().screen);
      if (!live) return;
      const view = viewportOf(frame);
      const key = `${view.height} ${view.top} ${view.bottom} ${view.scroll} ${view.keyboard ?? 0}`;
      if (key === last) return;
      last = key;
      postViewport(frame, view);
    };
    const schedule = () => {
      if (!pending) pending = requestAnimationFrame(sync);
    };
    sync();
    const resize = new ResizeObserver(schedule);
    resize.observe(document.documentElement);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // A phone keyboard opening, or the player panning a zoomed page, changes only the visual viewport.
    const view = window.visualViewport;
    view?.addEventListener("resize", schedule);
    view?.addEventListener("scroll", schedule);
    // Focus moving into or out of the game hands it the keyboard, or takes it back.
    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", schedule);

    let timer: ReturnType<typeof setTimeout> | undefined;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      clearTimeout(settleTimer);
      latest.current.onSettled?.();
    };
    const { puzzleNumber, maxTries, puzzle, savedState, events } = latest.current;
    const started = performance.now();
    let guessed = false;
    const stuck = events ? setTimeout(() => trackError("game", "Not ready after 15s", events), STUCK_MS) : undefined;
    const fonts = Promise.race([hostFonts(), new Promise<HostFont[]>((r) => (timer = setTimeout(() => r([]), FONT_WAIT_MS)))]);
    const detach = attachGame(
      frame,
      fonts.then((f) => ({ puzzleNumber, maxTries, puzzle, savedState, fonts: f, viewport: viewportOf(frame), units: currentUnitPrefs(), sound: { effects: getSoundSettings().effects } })),
      {
        onReady: () => {
          clearTimeout(stuck);
          if (events) track({ ...events, name: "puzzle_load", props: { ms: performance.now() - started } });
          live = true;
          settleTimer = setTimeout(settle, SETTLE_FALLBACK_MS);
          last = "";
          if (latest.current.focusOnReady !== false) frame.focus({ preventScroll: true });
          setConnected(true);
        },
        onState: (s) => latest.current.onState(s),
        onGuess: (t, meta) => {
          if (!guessed) preloadResultArt();
          // The first guess on a fresh board: the player started the puzzle.
          if (events && !guessed && t === 1) track({ ...events, name: "puzzle_start" });
          guessed = true;
          latest.current.onGuess?.(t, meta);
        },
        onComplete: (r) => latest.current.onComplete(r),
        onError: (m) => {
          clearTimeout(stuck);
          if (events) trackError("game", m, events);
          latest.current.onError(m);
        },
        onSize: (h) => {
          const was = frameHeight.current;
          clearTimeout(holdTimer);
          // Shrinking to one screen: a refit, the game about to measure itself again.
          if (was !== null && h < was && h <= screenEdges().screen) {
            setHold((held) => Math.max(held ?? 0, was));
            holdTimer = setTimeout(() => setHold(null), HOLD_MS);
          } else setHold(null);
          setContent(h);
          // After the new height is laid out.
          requestAnimationFrame(() => requestAnimationFrame(settle));
        },
        onScroll: (by) => scrollFor(frame, by),
        onSound: (cue) => {
          playCue(cue);
          // The player is tapping in the game: their first tap there can start the music too.
          nudgeAudio();
        },
        onMusic: (mode) => holdMusicForGame(mode === "off"),
        onField: (spans) => setFrameField(frame, spans),
      },
    );
    // The player changed their units (in another tab, say): the game redraws in them.
    const stopUnits = onUnitPrefsChange((units) => {
      if (live) postUnits(frame, units);
    });
    let effects = getSoundSettings().effects;
    const stopSound = onSoundSettingsChange((next) => {
      if (live && next.effects !== effects) postSound(frame, next);
      effects = next.effects;
    });
    return () => {
      stopSound();
      holdMusicForGame(false);
      stopUnits();
      detach();
      clearTimeout(timer);
      clearTimeout(stuck);
      clearTimeout(settleTimer);
      clearTimeout(holdTimer);
      cancelAnimationFrame(pending);
      resize.disconnect();
      forgetFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      view?.removeEventListener("resize", schedule);
      view?.removeEventListener("scroll", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", schedule);
    };
  }, [src, props.puzzleNumber]);

  const height = screen === null ? undefined : Math.max(screen, content ?? 0);
  frameHeight.current = height ?? null;
  const slotHeight = height === undefined ? undefined : Math.max(height, hold ?? 0);
  return (
    // The loader sits behind the transparent frame, so the game covers it the
    // moment it paints; it leaves once the game has connected.
    <div className="game-slot" style={slotHeight === undefined ? undefined : { height: slotHeight }}>
      {!connected && <GameLoader label={loadingLabel} />}
      <iframe
        ref={frameRef}
        className="game-frame"
        title={frameTitle}
        src={src}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        style={height === undefined || height === slotHeight ? undefined : { height }}
      />
    </div>
  );
}
