"use client";

import type { CompleteResult, GuessMeta, HostFont } from "@purrhaps/sdk";
import { attachGame } from "@purrhaps/sdk/host";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { hostFonts } from "@/lib/fonts";
import { Mascot } from "./Mascot";

export interface GameFrameHandle {
  focus(): void;
}

interface Props {
  ref?: Ref<GameFrameHandle>;
  src: string;
  /** Shown over the frame until the game is up, e.g. "Loading today's puzzle…". */
  loadingLabel: string;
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
}

/** Games get the host's font if it is ready by then; they never wait longer for it. */
const FONT_WAIT_MS = 1500;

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
 */
export function GameFrame({ ref, src, loadingLabel, ...props }: Props) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [connected, setConnected] = useState(false);

  useImperativeHandle(ref, () => ({ focus: () => frameRef.current?.focus() }), []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    setConnected(false);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const { puzzleNumber, maxTries, puzzle, savedState } = latest.current;
    const fonts = Promise.race([hostFonts(), new Promise<HostFont[]>((r) => (timer = setTimeout(() => r([]), FONT_WAIT_MS)))]);
    const detach = attachGame(
      frame,
      fonts.then((f) => ({ puzzleNumber, maxTries, puzzle, savedState, fonts: f })),
      {
        onReady: () => {
          if (latest.current.focusOnReady !== false) frame.focus();
          setConnected(true);
        },
        onState: (s) => latest.current.onState(s),
        onGuess: (t, meta) => latest.current.onGuess?.(t, meta),
        onComplete: (r) => latest.current.onComplete(r),
        onError: (m) => latest.current.onError(m),
      },
    );
    return () => {
      detach();
      clearTimeout(timer);
    };
  }, [src, props.puzzleNumber]);

  return (
    // The loader sits behind the transparent frame, so the game covers it the
    // moment it paints; it leaves once the game has connected.
    <div className="game-slot">
      {!connected && <GameLoader label={loadingLabel} />}
      <iframe
        ref={frameRef}
        className="game-frame"
        title="Daily puzzle"
        src={src}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}
