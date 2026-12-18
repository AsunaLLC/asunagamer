import { PALETTE } from "./palette";

/** Results are named for the player: Mewtex sulks when you win and gloats when you lose. */
export type Mood = "smug" | "won" | "lost" | "napping" | "error";

export const MOODS: readonly Mood[] = ["smug", "won", "lost", "napping", "error"];

const { cream, paper, tangerine, pink, lilac } = PALETTE;
const fur = "#422139";
const orchid = "#9e86f5";

const pads = `
  <ellipse cy="4" rx="8" ry="6"/>
  <circle cx="-9" cy="-5" r="3"/><circle cy="-9" r="3"/><circle cx="9" cy="-5" r="3"/>`;

function foot(side: -1 | 1) {
  return `<g transform="translate(${48 * side} 210) rotate(${25 * side})">
    <ellipse rx="21" ry="25" fill="${side === 1 ? tangerine : paper}"/>
    <g fill="${pink}" stroke="none">${pads}</g>
  </g>`;
}

function arm(side: -1 | 1, mood: Mood) {
  const raised = mood === "lost";
  const [x, y] = raised ? [-86, 151] : mood === "won" ? [-21, 184] : [-28, 190];
  const curve = raised ? "M-47 167Q-71 184-86 151" : mood === "won" ? "M-48 165Q-46 188-21 184" : "M-53 166Q-49 187-28 190";
  return `<g transform="scale(${-side} 1)" fill="none">
    <path d="${curve}" stroke-width="35"/>
    ${side === -1 ? `<path d="${curve}" stroke="${tangerine}" stroke-width="23"/>` : ""}
    <g transform="translate(${x} ${y})">
      <circle r="12" fill="${paper}" stroke="none"/>
      ${raised ? `<g transform="scale(.78)" fill="${pink}" stroke="none">${pads}</g>` : '<path d="M-4 10V6M4 10V6" stroke-width="3"/>'}
    </g>
  </g>`;
}

function body(mood: Mood) {
  return `
    <g transform="rotate(${mood === "lost" ? -17 : mood === "won" ? 9 : 0} 43 207)">
      <g class="pp-mewtex-tail" fill="none">
        <path d="M43 211Q105 224 103 185Q103 161 91 162" stroke-width="33"/>
        <path d="M102 185Q103 161 91 162" stroke="${tangerine}" stroke-width="21"/>
      </g>
    </g>
    <path d="M-50 137C-85 192-69 231 0 231C69 231 85 192 50 137Z" fill="${paper}" stroke-width="7"/>
    <circle cy="183" r="44" fill="${cream}" stroke="none"/>
    <g transform="translate(0 ${mood === "lost" ? 180 : 194}) rotate(-7)">
      <path d="M-21-20H21Q26-20 26-14L29 13Q30 23 20 23H-20Q-30 23-29 13L-26-14Q-26-20-21-20Z" fill="#6544b9" stroke-width="5"/>
      <rect x="-21" y="-20" width="42" height="34" rx="5" fill="${orchid}" stroke-width="4"/>
      <g transform="translate(0 -2)" fill="${cream}" stroke="none">${pads}</g>
    </g>
    ${foot(-1)}${foot(1)}${arm(-1, mood)}${arm(1, mood)}`;
}

const pupil = `
  <ellipse cx="-38" cy="2" rx="13.5" ry="16" fill="${fur}"/>
  <circle cx="-42" cy="-5" r="4.6" fill="${paper}"/>
  <circle cx="-33" cy="7" r="2.1" fill="#ffbf93"/>`;

const expressions: Record<Mood, string> = {
  smug: `
    <g class="pp-mewtex-eyes" stroke="none">${pupil}<g transform="scale(-1 1)">${pupil}</g></g>
    <path d="M0 16V20M-12 20Q-6 28 0 20Q8 28 14 17"/>`,
  won: `
    <path d="M-49-9L-24-3M-46 6H-26M49-9L24-3M46 6H26M-10 26Q0 17 10 26"/>
    <path d="M56-41C52-34 42-21 55-21Q68-22 56-41Z" fill="${lilac}" stroke-width="3.5"/>`,
  lost: `
    <path d="M-49 4Q-37-16-23 4M49 4Q37-16 23 4" stroke-width="7"/>
    <path d="M-13 18Q0 22 13 18Q12 35 0 35Q-12 35-13 18Z" fill="${pink}" stroke-width="4.5"/>`,
  napping: `
    <path d="M-49-2Q-36 11-23-2M23-2Q36 11 49-2"/>
    <ellipse cy="24" rx="5" ry="4" fill="${pink}" stroke-width="3"/>`,
  error: `
    <path d="M-46-10L-26 10M-26-10L-46 10M26-10L46 10M46-10L26 10M-13 24Q-7 17 0 24T13 24"/>`,
};

function head(mood: Mood) {
  const tilt = mood === "lost" ? 4 : mood === "won" ? -20 : 0;
  return `
    <g transform="rotate(${tilt} -57 -37)">
      <g class="pp-mewtex-ear">
        <path d="M-75-15C-79-37-82-72-68-76Q-57-80-26-49L-33-19Z" fill="${tangerine}"/>
        <path d="M-66-31Q-71-62-64-63Q-58-64-44-46Z" fill="${pink}" stroke="none"/>
      </g>
    </g>
    <g transform="scale(-1 1) rotate(${tilt} -57 -37)">
      <path d="M-78-15Q-95-36-78-59Q-62-79-22-48L-37-15Z" fill="${fur}"/>
      <path d="M-81-31Q-82-60-50-50L-62-27Z" fill="${pink}" stroke="none"/>
    </g>
    <path d="M-79-8Q-71-55-15-57Q28-62 57-42Q76-29 80-3C95 46 43 58 1 58C-47 58-96 43-79-8Z" fill="${paper}"/>
    <path d="M-74-12Q-68-44-31-50Q-10-51-17-28C-25-11-50 9-77 3Z" fill="${tangerine}" stroke="none"/>
    <path d="M23-53Q63-47 73-16Q35-3 23-53" fill="${fur}" stroke="none"/>
    <path d="M-72 16L-91 20M72 16L91 20" stroke-width="4.5"/>
    <rect transform="translate(22 -41) rotate(23)" x="-13" y="-6" width="26" height="12" rx="6" fill="${orchid}" stroke-width="4"/>
    <g fill="${cream}" stroke-width="5.7">
      <ellipse cx="-36" rx="28" ry="27"/><ellipse cx="36" rx="28" ry="27"/>
      <path d="M-8-1Q0-7 8-1" fill="none"/>
      <path d="M-55-10Q-53-15-47-17M55-10Q53-15 47-17" stroke="${paper}" fill="none" stroke-width="5"/>
    </g>
    <g fill="${pink}" stroke="none">
      <ellipse cx="-53" cy="29" rx="11" ry="5.5"/><ellipse cx="53" cy="29" rx="11" ry="5.5"/>
    </g>
    <path d="M-5 12Q0 10 5 12L0 16Z" fill="${fur}" stroke-width="3"/>
    <g fill="none" stroke-width="5">${expressions[mood]}</g>`;
}

/** The wordmark uses the same face as the full mascot, without the body or keycap. */
export function mascotHeadSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-98 -84 196 152" aria-hidden="true" focusable="false"
    stroke="${fur}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${head("smug")}</svg>`;
}

/** Static, ID-free markup: the host and games can render several cats at once. */
export function mascotSvg(mood: Mood): string {
  const pose = mood === "won" ? "translate(0 106) rotate(-2 0 42)"
    : mood === "lost" ? "translate(0 96) rotate(11 0 42)"
    : "translate(0 101) rotate(5 0 42)";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 260" aria-hidden="true" focusable="false"
    stroke="${fur}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
    <g transform="translate(126 16) scale(.9)">
      ${body(mood)}
      <g transform="${pose}" stroke-width="7">${head(mood)}</g>
    </g>
  </svg>`;
}

/** A paw print in currentColor, used for lives and streaks. */
export const PAW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><ellipse cx="12" cy="16" rx="6" ry="5"/><circle cx="5" cy="10" r="2.6"/><circle cx="9.5" cy="5.5" r="2.6"/><circle cx="14.5" cy="5.5" r="2.6"/><circle cx="19" cy="10" r="2.6"/></svg>`;
