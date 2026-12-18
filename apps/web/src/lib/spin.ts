"use client";

import { isGameId, isLevelId, spinAllowance, SpinStore } from "@purrhaps/core";
import { useCallback, useEffect, useState } from "react";
import { BASE_PATH } from "./config";
import { currentPuzzleNumber } from "./day";
import { getStorage } from "./storage";

let instance: SpinStore | undefined;

/** Spin progress on this device, apart from daily results (`dg:spin:v1:*`). */
export function getSpinStore(): SpinStore {
  return (instance ??= new SpinStore(getStorage()));
}

/** The spin page for one level. Relative to the site, like `playHref`. */
export function spinHref(game: string, level: string): string {
  return `${BASE_PATH}/spin/?game=${encodeURIComponent(game)}&level=${encodeURIComponent(level)}`;
}

/** `?game=<id>&level=<level>` from a spin URL, or null when either is missing or malformed. */
export function parseSpinParams(search: string): { game: string; level: string } | null {
  const params = new URLSearchParams(search);
  const game = params.get("game");
  const level = params.get("level");
  return isGameId(game) && isLevelId(level) ? { game, level } : null;
}

export interface SpinAllowance {
  /** Spins started today (Seattle puzzle day). Null until read after hydration. */
  spinsToday: number | null;
  allowed: boolean;
  /** Spins left today, or null for no limit. */
  remaining: number | null;
  /** Count a spin that is starting on `game`. */
  count(game: string): void;
}

/**
 * How many spins the player has left today. The single hook point for a
 * future free/paid cap (`spinAllowance` in @purrhaps/core); today every spin
 * is allowed. Reads storage after hydration.
 */
export function useSpinAllowance(): SpinAllowance {
  const [spinsToday, setSpinsToday] = useState<number | null>(null);
  useEffect(() => {
    setSpinsToday(getSpinStore().spinsOn(currentPuzzleNumber()));
  }, []);
  const count = useCallback((game: string) => {
    try {
      setSpinsToday(getSpinStore().countSpin(currentPuzzleNumber(), game));
    } catch {
      // Storage full or blocked: the spin still plays.
    }
  }, []);
  const { allowed, remaining } = spinAllowance(spinsToday ?? 0);
  return { spinsToday, allowed, remaining, count };
}
