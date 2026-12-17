/**
 * How the host celebrates a finished puzzle. The better the tier, the bigger
 * and rarer the reaction; Mewtex is always the sore loser, never the cheerleader.
 *
 * DOM-free and deterministic: the same finish gets the same celebration for
 * everyone, so a rare Purrfect day is something players can talk about.
 */
import type { Tier } from "./tiers";

export type Celebration = Tier | "rare" | "sweep";

/** About one in this many puzzles turns a Purrfect into the rare reaction. */
export const RARE_PURRFECT_ONE_IN = 8;

/** A small integer hash, so rare puzzles don't fall on a visible every-eighth pattern. */
function mix(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Whether a Purrfect on this puzzle (number and slot 1..3) gets the rare reaction. */
export function isRarePurrfect(puzzleNumber: number, slot: number): boolean {
  return mix(puzzleNumber * 4 + slot) % RARE_PURRFECT_ONE_IN === 0;
}

/**
 * The reaction for a finish. `dayTiers` holds the tiers of every puzzle of
 * the day finished so far, this one included: a clean sweep (every puzzle of
 * the day Purrfect) outranks the rare reaction.
 */
export function celebrationFor(
  tier: Tier,
  at: { puzzleNumber: number; slot: number; dayTiers: readonly Tier[]; puzzlesPerDay: number },
): Celebration {
  if (tier !== "purrfect") return tier;
  if (at.dayTiers.length >= at.puzzlesPerDay && at.dayTiers.every((t) => t === "purrfect")) return "sweep";
  if (isRarePurrfect(at.puzzleNumber, at.slot)) return "rare";
  return "purrfect";
}

/** Mewtex's lines for the top reactions (other tiers use the won/lost lines). */
export const CELEBRATION_LINES = {
  purrfect: ["Error 418: I'm a sore loser.", "Purrfect? Recompiling my ego.", "That shouldn't be possible. Filing a bug."],
  rare: ["Purrfect detected. Rebooting pride.", "Critical error: human too good.", "Kernel panic. Purr panic."],
  sweep: ["Three for three? I quit.", "All Purrfect. I'm going for a walk.", "Clean sweep. I need a nap."],
} as const;

export function celebrationLine(kind: keyof typeof CELEBRATION_LINES, seed: number): string {
  const lines = CELEBRATION_LINES[kind];
  return lines[Math.abs(Math.trunc(seed)) % lines.length] ?? lines[0];
}
