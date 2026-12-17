import { PALETTE } from "./palette";

/** Results are named for the player: Mewtex sulks when you win and gloats when you lose. */
export type Mood = "smug" | "won" | "lost" | "napping" | "error";

export const MOODS: readonly Mood[] = ["smug", "won", "lost", "napping", "error"];

const { ink, cream, paper, tangerine, pink, purple, lilac } = PALETTE;

// All geometry is local to the SVG. Avoid IDs: several cats can share a page.
const BODY = `
  <path fill="none" stroke-width="24" d="M155 175C213 199 239 119 200 115"/>
  <path fill="none" stroke="${tangerine}" stroke-width="13" d="M155 175C213 199 239 119 200 115"/>
  <path fill="none" stroke-width="5" d="M207 134l13-4M205 149l11 5"/>
  <path d="M50 176Q53 96 115 96Q175 96 181 176Z"/>
  <path fill="${cream}" stroke="none" d="M72 168Q80 108 115 108Q150 108 158 168Z"/>
  <path fill="none" stroke="${purple}" stroke-width="8" d="M89 109L114 141L139 109"/>
  <rect x="101" y="132" width="26" height="25" rx="6" fill="${paper}" stroke-width="4"/>
  <g fill="${purple}" stroke="none">
    <ellipse cx="114" cy="148" rx="6" ry="4.5"/>
    <circle cx="108" cy="142" r="2"/><circle cx="114" cy="139" r="2"/><circle cx="120" cy="142" r="2"/>
  </g>`;

const KEYBOARD = `
  <path fill="${lilac}" d="M20 200V211Q20 221 30 221H210Q220 221 220 211V200Z"/>
  <path fill="${purple}" d="M46 164H194Q202 164 205 171L219 197Q223 206 212 206H28Q17 206 21 197L35 171Q38 164 46 164Z"/>
  <g fill="${cream}" stroke="none">
    <rect x="42" y="173" width="18" height="10" rx="3"/>
    <rect x="65" y="173" width="18" height="10" rx="3"/>
    <rect x="88" y="173" width="18" height="10" rx="3"/>
    <rect x="111" y="173" width="18" height="10" rx="3"/>
    <rect x="134" y="173" width="18" height="10" rx="3"/>
    <rect x="157" y="173" width="18" height="10" rx="3"/>
    <rect x="180" y="173" width="18" height="10" rx="3"/>
    <rect x="34" y="189" width="21" height="10" rx="3"/>
    <rect x="60" y="189" width="21" height="10" rx="3"/>
    <rect x="86" y="189" width="68" height="10" rx="3"/>
    <rect x="159" y="189" width="21" height="10" rx="3"/>
    <rect x="185" y="189" width="21" height="10" rx="3" fill="${tangerine}"/>
  </g>`;

const PAWS = `
  <path d="M82 134C76 160 56 162 35 146C12 129 19 109 34 108Q48 107 63 127"/>
  <g transform="translate(40 128) rotate(-30)" stroke="none">
    <ellipse rx="14.5" ry="16" fill="${paper}"/>
    <g fill="${pink}">
      <ellipse cy="5" rx="7" ry="5.5"/>
      <circle cx="-9" cy="-4" r="3.2"/><circle cy="-9" r="3.2"/><circle cx="9" cy="-4" r="3.2"/>
    </g>
  </g>
  <path d="M144 133Q140 149 144 161H176Q177 137 158 111"/>
  <path fill="${paper}" d="M142 163C142 142 178 142 178 163Q178 176 160 176Q142 176 142 163Z"/>
  <path stroke-width="4" d="M154 174V168M166 174V168"/>`;

const HEAD = `
  <path d="M-56-13L-58-51Q-58-62-48-56L-21-39Q0-45 21-39L48-56Q58-62 58-51L56-13C76 25 46 43 0 43S-76 25-56-13Z"/>
  <g stroke="none">
    <path fill="${pink}" d="M-48-23L-49-45L-32-34ZM48-23L49-45L32-34Z"/>
    <path fill="${ink}" d="M-21-39Q-15-16-10-41L-21-39M-6-42Q0-11 6-42ZM10-41Q15-16 21-39ZM-60 0L-49 4L-61 7ZM60 0L49 4L61 7Z"/>
    <path fill="${cream}" d="M-53 21Q-40 26-17 14Q0 5 17 14Q40 26 53 21C35 47-35 47-53 21Z"/>
    <ellipse cx="-38" cy="19" rx="6" ry="3" fill="${pink}"/>
    <ellipse cx="38" cy="19" rx="6" ry="3" fill="${pink}"/>
  </g>
  <path stroke-width="4" d="M-47 13L-72 9M-45 22L-68 25M47 13L72 9M45 22L68 25"/>
  <g fill="${cream}" stroke="${purple}" stroke-width="5">
    <path fill="none" d="M-55-9L-45-5M-7-2Q0-6 7-2M55-9L45-5"/>
    <circle cx="-26" cy="-2" r="19.5"/><circle cx="26" cy="-2" r="19.5"/>
  </g>
  <path fill="${paper}" stroke="none" d="M0 9C-24-3-33 32 0 27C33 32 24-3 0 9Z"/>
  <path fill="${pink}" stroke-width="3" d="M-5 9Q0 7 5 9L0 13Z"/>`;

const EXPRESSIONS: Record<Mood, string> = {
  smug: `
    <path fill="${ink}" stroke="none" d="M-36-6Q-29 14-16-4ZM36-6Q29 14 16-4Z"/>
    <path stroke="${cream}" d="M-24-3v4M24-3v4"/>
    <path d="M-36-6L-16-4M36-6L16-4M0 13V16M-11 16Q-6 22 0 16Q8 22 13 14"/>`,
  won: `
    <path d="M-35-9L-17-3M35-9L17-3M-34 4H-18M34 4H18M-10 23Q0 15 10 23"/>
    <path fill="${lilac}" stroke-width="3" d="M46-32C24-8 65-8 46-32Z"/>`,
  lost: `
    <path stroke-width="6" d="M-35 1Q-26-14-17 1M17 1Q26-14 35 1"/>
    <path fill="${pink}" d="M-12 15Q0 19 12 15Q12 30 0 30Q-12 30-12 15Z"/>`,
  napping: `
    <path d="M-35-3Q-26 6-17-3M17-3Q26 6 35-3"/>
    <ellipse cy="21" rx="4" ry="3" fill="${pink}" stroke-width="3"/>`,
  error: `
    <path d="M-33-9L-19 5M-19-9L-33 5M19-9L33 5M33-9L19 5M-12 21Q-6 15 0 21T12 21"/>`,
};

/** Static decorative markup shared by the host and sandboxed games. */
export function mascotSvg(mood: Mood): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" aria-hidden="true" focusable="false"
    fill="${tangerine}" stroke="${ink}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">
    ${BODY}${KEYBOARD}${PAWS}
    <g transform="translate(115 77) rotate(-4) scale(1.04)">
      ${HEAD}
      <g stroke-width="4" fill="none">${EXPRESSIONS[mood]}</g>
    </g>
    <path fill="${paper}" stroke-width="4" d="M10 48L14 83L22 74L29 86L38 81L30 69L43 66Z"/>
  </svg>`;
}

/** A paw print in currentColor, used for lives and streaks. */
export const PAW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><ellipse cx="12" cy="16" rx="6" ry="5"/><circle cx="5" cy="10" r="2.6"/><circle cx="9.5" cy="5.5" r="2.6"/><circle cx="14.5" cy="5.5" r="2.6"/><circle cx="19" cy="10" r="2.6"/></svg>`;
