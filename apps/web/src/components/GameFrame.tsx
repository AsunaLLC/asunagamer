"use client";

import type { CompleteResult } from "@purrhaps/sdk";
import { attachGame } from "@purrhaps/sdk/host";
import { type Ref, useEffect, useImperativeHandle, useRef } from "react";

export interface GameFrameHandle {
  focus(): void;
}

interface Props {
  ref?: Ref<GameFrameHandle>;
  src: string;
  puzzleNumber: number;
  maxTries: number;
  puzzle: unknown;
  /** Read once when the game connects; the game owns its state afterwards. */
  savedState: unknown;
  onState(state: unknown): void;
  onGuess?(tries: number): void;
  onComplete(result: CompleteResult): void;
  onError(message: string): void;
}

/**
 * Hosts one game bundle in a sandboxed iframe. `allow-scripts` WITHOUT
 * `allow-same-origin` gives the game an opaque origin: it cannot read the
 * host's storage, cookies or DOM, even when served from the same site.
 */
export function GameFrame({ ref, src, ...props }: Props) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  latest.current = props;

  useImperativeHandle(ref, () => ({ focus: () => frameRef.current?.focus() }), []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const { puzzleNumber, maxTries, puzzle, savedState } = latest.current;
    return attachGame(
      frame,
      { puzzleNumber, maxTries, puzzle, savedState },
      {
        onReady: () => frame.focus(),
        onState: (s) => latest.current.onState(s),
        onGuess: (t) => latest.current.onGuess?.(t),
        onComplete: (r) => latest.current.onComplete(r),
        onError: (m) => latest.current.onError(m),
      },
    );
  }, [src, props.puzzleNumber]);

  return (
    <iframe
      ref={frameRef}
      className="game-frame"
      title="Daily puzzle"
      src={src}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
    />
  );
}
