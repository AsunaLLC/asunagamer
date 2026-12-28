import type { PuzzleStatus } from "@purrhaps/core";
import type { DevState } from "./dev-status";
import type { PremiumState } from "./premium";

/** What a day's progress needs to say for the access rule. */
interface SlotPlay {
  status: PuzzleStatus;
  result: unknown;
}

export type DayAccess = "open" | "checking" | "premium" | "future";

/**
 * The dev tier, when it is switched on (`DEV_TIER_ENABLED`): days after today
 * are for devs only. Leave it out and those days stay open.
 */
export interface DevTier {
  enabled: boolean;
  dev: DevState;
}

const isDev = (dev: DevState) => dev.status === "ready" && dev.dev;

/**
 * Does "All days" list this day? Today and earlier always; days after today
 * only for a confirmed dev (never while still checking).
 */
export function showsDay(puzzleNumber: number, today: number, devTier: DevTier): boolean {
  return puzzleNumber <= today || !devTier.enabled || isDev(devTier.dev);
}

/**
 * May the player open this day? Today (and anything not in the past) is
 * always open. A past day is open with Premium, or when the player has
 * already started or finished any of its puzzles, so a lapsed subscriber
 * keeps their own boards. While Premium is still being checked, wait.
 *
 * With `devTier` on, a day after today is open only to a dev: everyone else
 * gets "future" (shown as not ready yet), even if they played it before.
 * A dev also opens every past day (the database gives devs Premium too).
 */
export function dayAccess(opts: {
  enabled: boolean;
  puzzleNumber: number;
  today: number;
  progress: readonly SlotPlay[];
  premium: PremiumState;
  devTier?: DevTier;
}): DayAccess {
  const { enabled, puzzleNumber, today, progress, premium, devTier } = opts;
  if (devTier?.enabled && puzzleNumber > today) {
    if (isDev(devTier.dev)) return "open";
    return devTier.dev.status === "unknown" ? "checking" : "future";
  }
  if (!enabled || puzzleNumber >= today) return "open";
  if (devTier && isDev(devTier.dev)) return "open";
  if (progress.some((p) => p.result || p.status !== "unplayed")) return "open";
  if (premium.status === "unknown") return "checking";
  return premium.value.premium ? "open" : "premium";
}

/**
 * May the player use a Premium-only feature (unlimited random games, All
 * days)? With Premium on, only Premium players may; everyone else, guests
 * included, sees the Premium sheet. While Premium is still being checked,
 * wait. The one free random game a day is `useSpinOffer` (lib/spin.ts).
 */
export function premiumOnlyAccess(opts: { enabled: boolean; premium: PremiumState }): DayAccess {
  const { enabled, premium } = opts;
  if (!enabled) return "open";
  if (premium.status === "unknown") return "checking";
  return premium.value.premium ? "open" : "premium";
}
