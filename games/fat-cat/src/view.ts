/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { formatNumber, judge, type Mark, offBy } from "./logic";

const BAND: Record<Mark, string> = { hit: "Within 5%", near: "Within 25%", miss: "More than 25% off" };

// Static SVG icons (no emoji or symbol glyphs on screen); stroked in the row's ink colour.
const icon = (d: string) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICONS = {
  hit: icon("M3 8.5l3.2 3.2L13 4.8"),
  higher: icon("M8 13V3M3.5 7.5L8 3l4.5 4.5"),
  lower: icon("M8 3v10M3.5 8.5L8 13l4.5-4.5"),
};

/** Pass `tryNumber` once the game is over: the row then shows its try and exactly how far off it was. */
export function guessRow(guess: number, answer: number, unit: string, tryNumber?: number): HTMLElement {
  const { mark, direction } = judge(guess, answer);
  const review = tryNumber !== undefined;
  const row = el("li", `guess ${mark}`);
  if (review) row.appendChild(el("span", "guess-try", String(tryNumber)));
  row.appendChild(el("span", "guess-value", `${formatNumber(guess)}${unit ? ` ${unit}` : ""}`));
  const band = review ? offBy(guess, answer) : BAND[mark];
  row.appendChild(el("span", "guess-band", band));
  const arrow = row.appendChild(el("span", "guess-arrow"));
  arrow.innerHTML = mark === "hit" ? ICONS.hit : direction === "higher" ? ICONS.higher : ICONS.lower;
  const hint = review || mark === "hit" ? "" : direction === "higher" ? ", the answer is higher" : ", the answer is lower";
  row.setAttribute("aria-label", `${review ? `Try ${tryNumber}, ` : ""}${formatNumber(guess)}: ${band}${hint}`);
  return row;
}

/** The plain counter beside the paw icons. */
export function triesLeft(left: number): string {
  return `${left} ${left === 1 ? "try" : "tries"} left`;
}

export function questionCard(question: string): HTMLElement {
  return el("h1", "question", question);
}
