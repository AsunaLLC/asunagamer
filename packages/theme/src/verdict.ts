/**
 * Right and wrong for a single answer: words, icons and colours shared by
 * every game. Keep hex values in sync with `verdict.css` (theme.test.ts).
 * These are not score tiers; see docs/creating-a-game.md, "Showing right and wrong".
 */
import { PALETTE } from "./palette";

export type Verdict = "right" | "wrong" | "close" | "skipped";

export const VERDICTS: readonly Verdict[] = ["right", "wrong", "close", "skipped"] as const;

/** The plain word for each verdict, for labels and screen readers. */
export const VERDICT_WORDS: Readonly<Record<Verdict, string>> = {
  right: "Right",
  wrong: "Wrong",
  close: "Close",
  skipped: "Skipped",
};

export interface VerdictSwatch {
  /** Solid fill for marks and revealed answers. */
  readonly bg: string;
  /** Text and icon colour on `bg` (WCAG AA >= 4.5:1). */
  readonly text: string;
  /** Pale tint for whole review rows; ink text. */
  readonly soft: string;
}

export const VERDICT_COLORS: Readonly<Record<Verdict, VerdictSwatch>> = {
  right: { bg: "#127a52", text: "#ffffff", soft: "#dcefe4" },
  wrong: { bg: "#c8243a", text: "#ffffff", soft: "#fbe1e3" },
  close: { bg: "#f5c542", text: PALETTE.ink, soft: "#fdf1cc" },
  skipped: { bg: PALETTE.paper, text: PALETTE.muted, soft: PALETTE.paper },
};

const icon = (path: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${path}" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** Check, X, wave and dash. Static markup, safe for innerHTML. */
export const VERDICT_SVG: Readonly<Record<Verdict, string>> = {
  right: icon("M5 12.5l4.5 4.5L19 7.5"),
  wrong: icon("M7 7l10 10M17 7L7 17"),
  close: icon("M5 13c2.3-3 4.7-3 7 0s4.7 3 7 0"),
  skipped: icon("M7 12h10"),
};

/** "4 right, 1 wrong, 1 to go": the spoken version of a row of marks. */
export function verdictTally(results: readonly (Verdict | undefined)[], total = results.length): string {
  const parts = VERDICTS.flatMap((v) => {
    const n = results.filter((r) => r === v).length;
    return n || v === "right" || v === "wrong" ? [`${n} ${VERDICT_WORDS[v].toLowerCase()}`] : [];
  });
  const left = total - results.filter((r) => r !== undefined).length;
  if (left > 0) parts.push(`${left} to go`);
  return parts.join(", ");
}
