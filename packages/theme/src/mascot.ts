/**
 * The Purrhaps cat, as plain SVG strings so both the host (React) and the
 * sandboxed games (vanilla DOM) can use it. No DOM access here.
 *
 * The strings are static and built only from the constants below, so
 * inserting them with innerHTML is safe.
 */
import { PALETTE } from "./palette";

export type Mood = "smug" | "won" | "lost" | "napping";

export const MOODS: readonly Mood[] = ["smug", "won", "lost", "napping"];

const { ink, tangerine, pink, purple } = PALETTE;

const HEAD = `
  <path d="M18 48 L22 6 L50 30 Z" fill="${tangerine}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M102 48 L98 6 L70 30 Z" fill="${tangerine}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M26 40 L28 18 L42 31 Z" fill="${pink}"/>
  <path d="M94 40 L92 18 L78 31 Z" fill="${pink}"/>
  <ellipse cx="60" cy="62" rx="48" ry="40" fill="${tangerine}" stroke="${ink}" stroke-width="5"/>
  <path d="M56 72 L64 72 L60 77 Z" fill="${pink}"/>
  <path d="M12 70 L30 72 M12 80 L30 77 M108 70 L90 72 M108 80 L90 77" stroke="${ink}" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>`;

const FACES: Record<Mood, string> = {
  // Half-closed eyes and a lopsided smirk.
  smug: `
  <path d="M32 58 Q42 52 52 58 M68 58 Q78 52 88 58" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>
  <path d="M34 59 Q42 66 50 59 M70 59 Q78 66 86 59" fill="${ink}"/>
  <path d="M60 77 Q56 84 48 81 M60 77 Q68 86 78 78" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`,
  // Content, eyes shut, blushing: "called it".
  won: `
  <path d="M32 60 Q42 52 52 60 M68 60 Q78 52 88 60" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>
  <path d="M48 79 Q54 86 60 79 Q66 86 72 79" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>
  <ellipse cx="30" cy="72" rx="7" ry="4" fill="${pink}" opacity=".85"/>
  <ellipse cx="90" cy="72" rx="7" ry="4" fill="${pink}" opacity=".85"/>`,
  // Wide eyes, open mouth: just knocked something off the table.
  lost: `
  <circle cx="42" cy="58" r="9" fill="#fff" stroke="${ink}" stroke-width="3.5"/>
  <circle cx="42" cy="58" r="3.5" fill="${ink}"/>
  <circle cx="78" cy="58" r="9" fill="#fff" stroke="${ink}" stroke-width="3.5"/>
  <circle cx="78" cy="58" r="3.5" fill="${ink}"/>
  <ellipse cx="60" cy="87" rx="5" ry="6" fill="${ink}"/>`,
  napping: `
  <path d="M32 60 Q42 66 52 60 M68 60 Q78 66 88 60" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>
  <path d="M54 82 Q60 85 66 82" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>
  <path d="M94 12 h10 l-10 12 h10 M108 0 h7 l-7 8 h7" fill="none" stroke="${purple}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
};

/** The cat's head in the given mood. Decorative: the caller supplies any label. */
export function mascotSvg(mood: Mood): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -4 124 112" aria-hidden="true" focusable="false">${HEAD}${FACES[mood]}</svg>`;
}

/** A paw print in currentColor, used for lives and streaks. */
export const PAW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><ellipse cx="12" cy="16" rx="6" ry="5"/><circle cx="5" cy="10" r="2.6"/><circle cx="9.5" cy="5.5" r="2.6"/><circle cx="14.5" cy="5.5" r="2.6"/><circle cx="19" cy="10" r="2.6"/></svg>`;
