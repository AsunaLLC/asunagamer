import { PUZZLES_PER_DAY, type PuzzleResult, scoreTier } from "@purrhaps/core";
import { type Celebration, celebrationFor, celebrationLine, pickLine } from "@purrhaps/theme";
import { useCallback, useEffect, useRef, useState } from "react";

/** Mewtex's line for one puzzle of a day: varies by slot, the same for everyone. */
export function lineSeed(puzzleNumber: number, slot: number): number {
  return (puzzleNumber - 1) * PUZZLES_PER_DAY + slot;
}

/**
 * The finish reaction and Mewtex's line for a result. `dayResults` are the
 * day's finished results (this one included). Deterministic, so reopening
 * shows the same line; only a fresh finish animates.
 */
export function finishReaction(
  result: PuzzleResult,
  slot: number,
  dayResults: readonly PuzzleResult[],
  puzzlesPerDay = PUZZLES_PER_DAY,
): { kind: Celebration; line: string } {
  const kind = celebrationFor(scoreTier(result), {
    puzzleNumber: result.puzzleNumber,
    slot,
    dayTiers: dayResults.map(scoreTier),
    puzzlesPerDay,
  });
  const seed = lineSeed(result.puzzleNumber, slot);
  const line = kind === "purrfect" || kind === "rare" || kind === "sweep" ? celebrationLine(kind, seed) : pickLine(result.outcome, seed);
  return { kind, line };
}

/** Longest finish reaction, after which the sheet stops marking itself as playing (ms). */
const PLAY_MS = 5000;

/**
 * `run` counts fresh finishes (for the particle layer); `playing` is true for
 * a few seconds after one, so reopening the sheet later doesn't replay it.
 */
export function useCelebration(): { run: number; playing: boolean; start(): void } {
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const start = useCallback(() => {
    setRun((n) => n + 1);
    setPlaying(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPlaying(false), PLAY_MS);
  }, []);
  return { run, playing, start };
}
