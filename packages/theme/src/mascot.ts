import { body, cheer, head, nap, sulk, tail } from "./mewtex";

export const MOODS = ["smug", "won", "lost", "napping", "error"] as const;
export type Mood = (typeof MOODS)[number];

const smile = `<path d="M510 625q22 28 52 -4" fill="none" stroke="#000" stroke-linecap="round" stroke-width="24"/>`;
const surprise = `<ellipse cx="535" cy="636" rx="32" ry="43"/>
  <path d="M982 359Q998 308 1044 264Q1118 393 1034 401Q970 402 982 359Z" fill="#7454f7" stroke="#000" stroke-width="20"/>`;

function decorative(viewBox: string, art: string, motion = "pp-rest"): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" class="${motion}" viewBox="${viewBox}">${art}</svg>`;
}

export function mascotHeadSvg(): string {
  return decorative("147 0 850 850", head + smile);
}

/** Moods describe the player's result, so a win makes Mewtex sulk. */
export function mascotSvg(mood: Mood): string {
  switch (mood) {
    case "won":
      return decorative("35 35 588 588", `<g class="pp-mewtex-body">${sulk}</g>`, "pp-sulk");
    case "lost":
      return decorative("33 588 588 588", cheer);
    case "napping":
      return decorative("615 41 590 590", nap);
    case "error":
      return decorative("30 25 1190 1190", `${tail}${body}<g transform="rotate(-10 545 740)">${head}${surprise}</g>`);
    case "smug":
      return decorative("54 60 1150 1150", `<g class="pp-mewtex-tail">${tail}</g>${body}<g class="pp-mewtex-head">${head}${smile}</g>`, "pp-idle");
  }
}

/** A paw print in currentColor, used for lives and streaks. */
export const PAW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><ellipse cx="12" cy="16" rx="6" ry="5"/><circle cx="5" cy="10" r="2.6"/><circle cx="9.5" cy="5.5" r="2.6"/><circle cx="14.5" cy="5.5" r="2.6"/><circle cx="19" cy="10" r="2.6"/></svg>`;
