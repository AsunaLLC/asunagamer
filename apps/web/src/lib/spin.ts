"use client";

import { isGameId, isLevelId, type LevelManifest, puzzleStartsAt, type SpinResult, SpinStore } from "@purrhaps/core";
import { useEffect, useMemo, useState } from "react";
import { premiumOnlyAccess } from "./access";
import { fetchManifest } from "./cdn";
import { BASE_PATH, PREMIUM_ENABLED } from "./config";
import { currentPuzzleNumber } from "./day";
import { usePremium } from "./premium";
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

/**
 * What the player may spin:
 *   - unlimited: Premium (or Premium is off): any game, any time;
 *   - free: today's one free random game, the same for everyone. `played`
 *     once it's finished; it can be reopened until the day ends;
 *   - none: a free player, and today's couldn't be loaded.
 */
export type SpinOffer = { kind: "checking" | "unlimited" | "none" } | { kind: "free"; level: LevelManifest; played: boolean };

/** Today's free random game, from today's manifest (the lock adds it there). Null when there is none to be had. */
export async function fetchFreeLevel(): Promise<LevelManifest | null> {
  if (!PREMIUM_ENABLED) return null;
  return (await fetchManifest(currentPuzzleNumber()).catch(() => null))?.freeLevel ?? null;
}

/** Today's result on the free game. One from an earlier day doesn't count: the level has come round again. */
export function freeResult(level: LevelManifest): SpinResult | null {
  const result = getSpinStore().get(level.puzzle.game.id, level.level.id);
  return result && Date.parse(result.completedAt) >= puzzleStartsAt(currentPuzzleNumber()).getTime() ? result : null;
}

export function useSpinOffer(): SpinOffer {
  const access = premiumOnlyAccess({ enabled: PREMIUM_ENABLED, premium: usePremium() });
  const [free, setFree] = useState<{ level: LevelManifest; played: boolean } | null | undefined>(undefined);
  useEffect(() => {
    if (access !== "premium") return;
    let live = true;
    const refresh = () =>
      void fetchFreeLevel().then((level) => {
        if (!live) return;
        const played = !!level && !!freeResult(level);
        // Same answer: keep the same object, so nothing that depends on it restarts.
        setFree((now) => (now && now.level.level.id === level?.level.id && now.played === played ? now : level && { level, played }));
      });
    refresh();
    // Back from the game itself, or finished in another tab.
    window.addEventListener("pageshow", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [access]);
  return useMemo(() => {
    if (access === "open") return { kind: "unlimited" };
    if (access !== "premium" || free === undefined) return { kind: "checking" };
    return free ? { kind: "free", ...free } : { kind: "none" };
  }, [access, free]);
}
