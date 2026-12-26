/**
 * Right and wrong for a single answer: words, icons and colours shared by
 * every game. Keep hex values in sync with `verdict.css` (theme.test.ts).
 * These are not score tiers; see docs/creating-a-game.md, "Showing right and wrong".
 */
import { PAW_SVG } from "./mascot";
import { PALETTE } from "./palette";

export type Verdict = "right" | "wrong" | "close" | "skipped";

/** In the order a tally reads them: "3 right, 2 close, 1 wrong". */
export const VERDICTS: readonly Verdict[] = ["right", "close", "wrong", "skipped"] as const;

/** The plain word for each verdict, for labels and screen readers. */
export const VERDICT_WORDS: Readonly<Record<Verdict, string>> = {
  right: "Right",
  wrong: "Wrong",
  close: "Close",
  skipped: "Skipped",
};

export interface VerdictSwatch {
  /** The mark's colour on the page, and the fill for revealed answers (markAnswer). */
  readonly bg: string;
  /** Text and mark colour on `bg` (WCAG AA >= 4.5:1). */
  readonly text: string;
  /** Pale tint for whole review rows; ink text. */
  readonly soft: string;
  /** The verdict's word written on the page or its tint ("Close"): AA for text, where `bg` only has to be 3:1 for a mark. */
  readonly word: string;
}

export const VERDICT_COLORS: Readonly<Record<Verdict, VerdictSwatch>> = {
  right: { bg: PALETTE.purpleDark, text: "#ffffff", soft: "#ebe6ff", word: PALETTE.purpleDark },
  wrong: { bg: "#c8243a", text: "#ffffff", soft: "#fbe1e3", word: "#c8243a" },
  close: { bg: "#be7c00", text: PALETTE.plum, soft: "#fcefd2", word: "#8a5a00" },
  skipped: { bg: PALETTE.paper, text: PALETTE.muted, soft: PALETTE.paper, word: PALETTE.plum },
};

const icon = (path: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${path}" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** Paw, X, ~ and dash. Static markup, safe for innerHTML. */
export const VERDICT_SVG: Readonly<Record<Verdict, string>> = {
  right: PAW_SVG,
  wrong: icon("M6 6l12 12M18 6L6 18"),
  close: icon("M4 13.5c2.7-4 5.3-4 8 0s5.3 4 8 0"),
  skipped: icon("M7 12h10"),
};

/** "3 right, 2 close, 1 wrong, 1 to go": the spoken version of a row of marks. */
export function verdictTally(results: readonly (Verdict | undefined)[], total = results.length): string {
  const parts = VERDICTS.flatMap((v) => {
    const n = results.filter((r) => r === v).length;
    return n || v === "right" || v === "wrong" ? [`${n} ${VERDICT_WORDS[v].toLowerCase()}`] : [];
  });
  const left = total - results.filter((r) => r !== undefined).length;
  if (left > 0) parts.push(`${left} to go`);
  return parts.join(", ");
}
