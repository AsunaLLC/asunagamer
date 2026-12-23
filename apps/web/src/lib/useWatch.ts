import type { GuessMeta } from "@purrhaps/sdk";
import { createWatch, type Mood, type WatchEvent, type WatchOptions } from "@purrhaps/theme";
import { useCallback, useEffect, useRef, useState } from "react";
import { playChirp } from "./audio";

/** No moves for this long and Mewtex naps (ms). */
export const IDLE_MS = 45_000;
/** Away from the page at least this long and Mewtex remarks on it when the player returns (ms). */
export const AWAY_MS = 20_000;
/** How long a line stays up (ms). */
export const LINE_MS = 3500;

/** Mewtex on the perch: its face, its line (if any), and a count that ticks on every reaction. */
export interface PerchState {
  mood: Mood;
  line: string | null;
  beat: number;
}

const RESTING: PerchState = { mood: "smug", line: null, beat: 0 };

interface WatchSetup {
  /** Picks the lines (see `createWatch`); a new seed starts a fresh watch. */
  seed: number;
  /** A puzzle is being played: idle and away only count then. */
  active: boolean;
  maxTries: number;
  lives?: boolean;
}

/**
 * Mewtex watching a puzzle from the perch. Feed it the game's guesses and
 * activity (any message that says the player did something); it notices
 * idling and leaving the page by itself. Times are read in effects and
 * handlers only, never during render.
 */
export function useWatch({ seed, active, maxTries, lives }: WatchSetup) {
  const [perch, setPerch] = useState<PerchState>(RESTING);
  const watch = useRef(createWatch(seed));
  const napping = useRef(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lineTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback((event: WatchEvent) => {
    const r = watch.current.react(event, Date.now());
    if (!r) return;
    if (r.line) playChirp(r.mood);
    setPerch((p) => ({ mood: r.mood, line: r.line ?? (r.mood === p.mood ? p.line : null), beat: p.beat + 1 }));
    if (r.line) {
      clearTimeout(lineTimer.current);
      lineTimer.current = setTimeout(() => setPerch((p) => ({ ...p, line: null })), LINE_MS);
    }
  }, []);

  const armIdle = useCallback(() => {
    clearTimeout(idleTimer.current);
    if (!active) return;
    idleTimer.current = setTimeout(() => {
      if (document.visibilityState !== "visible") return;
      napping.current = true;
      show({ kind: "idle" });
    }, IDLE_MS);
  }, [active, show]);

  // A new puzzle: a fresh watch, Mewtex sitting up.
  useEffect(() => {
    watch.current = createWatch(seed);
    napping.current = false;
    clearTimeout(lineTimer.current);
    setPerch(RESTING);
  }, [seed]);

  useEffect(() => {
    armIdle();
    return () => clearTimeout(idleTimer.current);
  }, [armIdle]);

  useEffect(() => () => clearTimeout(lineTimer.current), []);

  // Leaving the page for a while and coming back.
  useEffect(() => {
    if (!active) return;
    let leftAt: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        leftAt = Date.now();
        return;
      }
      if (leftAt !== null && Date.now() - leftAt >= AWAY_MS) {
        napping.current = false;
        show({ kind: "back" });
        armIdle();
      }
      leftAt = null;
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [active, show, armIdle]);

  /** The player did something (the game saved its board). */
  const onActivity = useCallback(() => {
    if (napping.current) {
      napping.current = false;
      show({ kind: "wake" });
    }
    armIdle();
  }, [show, armIdle]);

  const onGuess = useCallback(
    (tries: number, meta?: GuessMeta) => {
      // A guess after a nap wakes Mewtex first; the cooldown then keeps the wake line up
      // unless the guess has something louder to say (lives running out).
      onActivity();
      const options: WatchOptions = {
        ...(lives !== undefined ? { lives } : {}),
        ...(meta?.livesLeft !== undefined ? { livesLeft: meta.livesLeft } : {}),
      };
      show({ kind: "guess", tries, maxTries, options });
    },
    [onActivity, show, lives, maxTries],
  );

  /** A fresh puzzle opened: Mewtex's handoff line (daily puzzles 2 and 3). */
  const onOpen = useCallback((slot: number, previousWon: boolean | null) => show({ kind: "open", slot, previousWon }), [show]);

  return { perch, onGuess, onActivity, onOpen };
}
