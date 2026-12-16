/**
 * Mewtex, the Purrhaps cat: a little computer who is also a cat. It writes
 * each day's game and dares you to beat it. Its face is a screen, so moods
 * are just different things drawn on that screen.
 *
 * Plain SVG strings so both the host (React) and the sandboxed games
 * (vanilla DOM) can use them. No DOM access here. The strings are static and
 * built only from the constants below, so inserting them with innerHTML is safe.
 *
 * Moods are named for the player's situation (the API games already use):
 *   smug     – default; daring you to play
 *   won      – you beat it; Mewtex is grumpy about it
 *   lost     – you ran out of lives; Mewtex gloats
 *   napping  – compiling: today's game isn't ready yet
 *   error    – something broke
 */
import { PALETTE } from "./palette";

export type Mood = "smug" | "won" | "lost" | "napping" | "error";

export const MOODS: readonly Mood[] = ["smug", "won", "lost", "napping", "error"];

const { ink, cream, tangerine, pink, purple } = PALETTE;

const BODY = `
  <path d="M50 58 L56 18 L86 44 Z M150 58 L144 18 L114 44 Z" fill="${cream}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M60 46 L62 32 L74 42 Z M140 46 L138 32 L126 42 Z" fill="${pink}"/>
  <path d="M84 156 L80 178 L120 178 L116 156" fill="${cream}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M120 176 C150 176 170 176 172 160 C174 148 186 148 186 160" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>
  <rect x="181" y="146" width="10" height="14" rx="2" fill="${purple}" stroke="${ink}" stroke-width="3.5"/>
  <rect x="30" y="40" width="140" height="116" rx="30" fill="${cream}" stroke="${ink}" stroke-width="5"/>
  <rect x="48" y="58" width="104" height="72" rx="16" fill="${ink}"/>
  <circle cx="150" cy="143" r="4" fill="${purple}"/>`;

const eye = `stroke="${tangerine}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
const mouth = `stroke="${pink}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" fill="none"`;

const SCREENS: Record<Mood, string> = {
  smug: `
  <path d="M66 96 L76 84 L86 96 M114 96 L124 84 L134 96" ${eye}/>
  <path d="M90 108 Q95 114 100 108 Q105 114 110 108" ${mouth}/>
  <rect x="120" y="112" width="12" height="5" rx="1" fill="${tangerine}"/>`,
  // You won: flat, unimpressed eyes, a frown and a sweat drop.
  won: `
  <path d="M64 92 L86 92 M114 92 L136 92" ${eye}/>
  <path d="M66 80 L84 85 M134 80 L116 85" stroke="${tangerine}" stroke-width="4" stroke-linecap="round"/>
  <path d="M90 114 Q100 106 110 114" ${mouth}/>
  <path d="M140 66 Q135 74 140 76 Q145 74 140 66 Z" fill="#8fd3ff"/>`,
  // You lost: big happy eyes, open grin and a sparkle.
  lost: `
  <path d="M64 94 L76 82 L88 94 M112 94 L124 82 L136 94" ${eye}/>
  <path d="M86 104 L114 104 Q112 120 100 120 Q88 120 86 104 Z" fill="${pink}"/>
  <path d="M136 66 v10 M131 71 h10" stroke="${tangerine}" stroke-width="3" stroke-linecap="round"/>`,
  // Compiling: closed eyes and a progress bar.
  napping: `
  <path d="M66 88 Q76 96 86 88 M114 88 Q124 96 134 88" ${eye}/>
  <rect x="68" y="106" width="64" height="10" rx="5" fill="none" stroke="${purple}" stroke-width="3"/>
  <rect x="71" y="109" width="36" height="4" rx="2" fill="${purple}"/>`,
  error: `
  <path d="M68 82 L84 98 M84 82 L68 98 M116 82 L132 98 M132 82 L116 98" ${eye}/>
  <path d="M86 112 Q93 106 100 112 Q107 118 114 112" ${mouth}/>`,
};

/** Mewtex in the given mood. Decorative: the caller supplies any label. */
export function mascotSvg(mood: Mood): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 190" aria-hidden="true" focusable="false">${BODY}${SCREENS[mood]}</svg>`;
}

/** A paw print in currentColor, used for lives and streaks. */
export const PAW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><ellipse cx="12" cy="16" rx="6" ry="5"/><circle cx="5" cy="10" r="2.6"/><circle cx="9.5" cy="5.5" r="2.6"/><circle cx="14.5" cy="5.5" r="2.6"/><circle cx="19" cy="10" r="2.6"/></svg>`;
