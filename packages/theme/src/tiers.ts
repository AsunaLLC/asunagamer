/**
 * Ordered score-tier palette shared by the host and every game.
 * Keep hex values in sync with `--pp-tier-*` in `tokens.css` (verified by `theme.test.ts`).
 *
 * Descending visual hierarchy on cream/paper (every pair >= 4.5:1 WCAG AA):
 *   purrfect (100)    – brand purple (`--pp-purple-dark`), white text (5.77:1)
 *   great    (80–99)  – fresh mint-teal, plum text (7.82:1)
 *   good     (60–79)  – brand tangerine, plum text (8.91:1)
 *   cleared  (<60)    – soft warm biscuit, plum text (10.80:1)
 *   missed   (lost)   – muted lilac (`--pp-lilac`), muted plum ink (5.40:1)
 */
import { PALETTE } from "./palette";

export type Tier = "purrfect" | "great" | "good" | "cleared" | "missed";

/** Score tiers in descending order from best to missed. */
export const TIER_ORDER: readonly Tier[] = [
  "purrfect",
  "great",
  "good",
  "cleared",
  "missed",
] as const;

export interface TierSwatch {
  /** Background colour (hex) for canvas/SVG or non-CSS callers. */
  readonly bg: string;
  /** Accessible foreground text colour (hex, WCAG AA >= 4.5:1 on `bg`). */
  readonly text: string;
  /** CSS custom property reference for the background (`var(--pp-tier-...)`). */
  readonly bgVar: string;
  /** CSS custom property reference for the text (`var(--pp-tier-...-text)`). */
  readonly textVar: string;
}

export const TIER_COLORS: Readonly<Record<Tier, TierSwatch>> = {
  purrfect: {
    bg: PALETTE.purpleDark,
    text: "#ffffff",
    bgVar: "var(--pp-tier-purrfect)",
    textVar: "var(--pp-tier-purrfect-text)",
  },
  great: {
    bg: "#5ac9a6",
    text: PALETTE.plum,
    bgVar: "var(--pp-tier-great)",
    textVar: "var(--pp-tier-great-text)",
  },
  good: {
    bg: PALETTE.tangerine,
    text: PALETTE.plum,
    bgVar: "var(--pp-tier-good)",
    textVar: "var(--pp-tier-good-text)",
  },
  cleared: {
    bg: "#edd29a",
    text: PALETTE.plum,
    bgVar: "var(--pp-tier-cleared)",
    textVar: "var(--pp-tier-cleared-text)",
  },
  missed: {
    bg: PALETTE.lilac,
    text: PALETTE.lilacInk,
    bgVar: "var(--pp-tier-missed)",
    textVar: "var(--pp-tier-missed-text)",
  },
} as const;

/** Return the canonical fill, accessible text colour, and CSS tokens for a score tier. */
export function tierColor(tier: Tier): TierSwatch {
  return TIER_COLORS[tier];
}
