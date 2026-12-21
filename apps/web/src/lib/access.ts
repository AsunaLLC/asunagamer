import type { PuzzleStatus } from "@purrhaps/core";
import type { PremiumState } from "./premium";

/** What a day's progress needs to say for the access rule. */
interface SlotPlay {
  status: PuzzleStatus;
  result: unknown;
}

export type DayAccess = "open" | "checking" | "premium";

/**
 * May the player open this day? Today (and anything not in the past) is
 * always open. A past day is open with Premium, or when the player has
 * already started or finished any of its puzzles, so a lapsed subscriber
 * keeps their own boards. While Premium is still being checked, wait.
 */
export function dayAccess(opts: {
  enabled: boolean;
  puzzleNumber: number;
  today: number;
  progress: readonly SlotPlay[];
  premium: PremiumState;
}): DayAccess {
  const { enabled, puzzleNumber, today, progress, premium } = opts;
  if (!enabled || puzzleNumber >= today) return "open";
  if (progress.some((p) => p.result || p.status !== "unplayed")) return "open";
  if (premium.status === "unknown") return "checking";
  return premium.value.premium ? "open" : "premium";
}

/**
 * May the player use a Premium-only feature (the random spin, All days)? With
 * Premium on, only Premium players may; everyone else, guests included, sees
 * the Premium sheet. While Premium is still being checked, wait.
 */
export function premiumOnlyAccess(opts: { enabled: boolean; premium: PremiumState }): DayAccess {
  const { enabled, premium } = opts;
  if (!enabled) return "open";
  if (premium.status === "unknown") return "checking";
  return premium.value.premium ? "open" : "premium";
}
