"use client";

import type { CompleteResult, GuessMeta, HostFont, ViewportInfo } from "@purrhaps/sdk";
import { attachGame, postSound, postUnits, postViewport } from "@purrhaps/sdk/host";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { holdMusicForGame, nudgeAudio, playCue } from "@/lib/audio";
import { hostFonts } from "@/lib/fonts";
import { getSoundSettings, onSoundSettingsChange } from "@/lib/soundSettings";
import { currentUnitPrefs, onUnitPrefsChange } from "@/lib/units";
import { Mascot } from "./Mascot";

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
  /**
   * The frame has its height: the game reported its content height, or never
   * will (a second after it connected). Anything below the frame stays put from here.
   */
  onSettled?(): void;
}

/** A game that never reports its height has the screen-high frame this long after it connects. */
const SETTLE_FALLBACK_MS = 1000;

/** Games get the host's font if it is ready by then; they never wait longer for it. */
const FONT_WAIT_MS = 1500;
/** The shortest screen a game is given, in CSS px (a landscape phone can be shorter). */
const MIN_SCREEN = 320;

/**
 * The screen as the game sees it. Host bars that cover an edge of the screen
 * while the page scrolls under them are marked `data-screen-edge="top"` or
 * `"bottom"`. The game's screen height is what the top bar leaves (it never
 * changes as results come and go, so the game isn't refitted); bars at the
 * bottom only trim the part of the game that is on screen.
 */
function screenEdges() {
  const vh = window.innerHeight;
  const top = document.querySelector<HTMLElement>('[data-screen-edge="top"]');
  const bottom = document.querySelector<HTMLElement>('[data-screen-edge="bottom"]');
  return {
    top: Math.max(0, top?.getBoundingClientRect().bottom ?? 0),
    bottom: Math.min(vh, bottom?.getBoundingClientRect().top ?? vh),
    screen: Math.max(MIN_SCREEN, Math.floor(vh - (top?.offsetHeight ?? 0))),
  };
}

/** Which part of the frame is on screen, in the game's px (see `ViewportInfo`). */
function viewportOf(frame: HTMLIFrameElement): ViewportInfo {
  const edges = screenEdges();
  const box = frame.getBoundingClientRect();
  const scroll = Math.round(edges.top - box.top);
  const top = Math.min(box.height, Math.max(0, scroll));
  const bottom = Math.min(box.height, Math.max(top, Math.round(edges.bottom - box.top)));
  return { height: edges.screen, top, bottom, scroll };
}

/**
 * Scroll the page by a game's request, but only as far as the game's own frame
 * reaches: a game can bring more of itself on screen, never move the host past it.
 */
function scrollFor(frame: HTMLIFrameElement, by: number) {
  const edges = screenEdges();
  const box = frame.getBoundingClientRect();
  const y = window.scrollY;
  let next = y + by;
  if (by > 0) next = Math.min(next, Math.max(y, y + box.bottom - edges.bottom));
  else next = Math.max(next, Math.min(y, y + box.top - edges.top));
  if (next !== y) window.scrollTo({ top: next, behavior: "instant" });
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

  useImperativeHandle(ref, () => ({ focus: () => frameRef.current?.focus({ preventScroll: true }) }), []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    setConnected(false);
    setContent(null);
    let live = false;
    let last = "";
    let pending = 0;
    // Keep the frame a screen tall, and tell the game which part of it is on screen.
    const sync = () => {
      pending = 0;
      setScreen(screenEdges().screen);
      if (!live) return;
      const view = viewportOf(frame);
      const key = `${view.height} ${view.top} ${view.bottom} ${view.scroll}`;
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

    let timer: ReturnType<typeof setTimeout> | undefined;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      clearTimeout(settleTimer);
      latest.current.onSettled?.();
    };
    const { puzzleNumber, maxTries, puzzle, savedState } = latest.current;
    const fonts = Promise.race([hostFonts(), new Promise<HostFont[]>((r) => (timer = setTimeout(() => r([]), FONT_WAIT_MS)))]);
    const detach = attachGame(
      frame,
      fonts.then((f) => ({ puzzleNumber, maxTries, puzzle, savedState, fonts: f, viewport: viewportOf(frame), units: currentUnitPrefs(), sound: { effects: getSoundSettings().effects } })),
      {
        onReady: () => {
          live = true;
          settleTimer = setTimeout(settle, SETTLE_FALLBACK_MS);
          last = "";
          if (latest.current.focusOnReady !== false) frame.focus({ preventScroll: true });
          setConnected(true);
        },
        onState: (s) => latest.current.onState(s),
        onGuess: (t, meta) => latest.current.onGuess?.(t, meta),
        onComplete: (r) => latest.current.onComplete(r),
        onError: (m) => latest.current.onError(m),
        onSize: (h) => {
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
      clearTimeout(settleTimer);
      cancelAnimationFrame(pending);
      resize.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [src, props.puzzleNumber]);

  const height = screen === null ? undefined : Math.max(screen, content ?? 0);
  return (
    // The loader sits behind the transparent frame, so the game covers it the
    // moment it paints; it leaves once the game has connected.
    <div className="game-slot" style={height === undefined ? undefined : { height }}>
      {!connected && <GameLoader label={loadingLabel} />}
      <iframe
        ref={frameRef}
        className="game-frame"
        title={frameTitle}
        src={src}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}
