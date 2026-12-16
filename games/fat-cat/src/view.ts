/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { formatNumber, judge, type Mark, offBy } from "./logic";

const BAND: Record<Mark, string> = { hit: "Within 5%", near: "Within 25%", miss: "More than 25% off" };

/** Pass `tryNumber` once the game is over: the row then shows its try and exactly how far off it was. */
export function guessRow(guess: number, answer: number, unit: string, tryNumber?: number): HTMLElement {
  const { mark, direction } = judge(guess, answer);
  const review = tryNumber !== undefined;
  const row = el("li", `guess ${mark}`);
  if (review) row.appendChild(el("span", "guess-try", String(tryNumber)));
  row.appendChild(el("span", "guess-value", `${formatNumber(guess)}${unit ? ` ${unit}` : ""}`));
  const band = review ? offBy(guess, answer) : BAND[mark];
  row.appendChild(el("span", "guess-band", band));
  const arrow = mark === "hit" ? "✓" : direction === "higher" ? "↑" : "↓";
  row.appendChild(el("span", "guess-arrow", arrow));
  const hint = review || mark === "hit" ? "" : direction === "higher" ? ", the answer is higher" : ", the answer is lower";
  row.setAttribute("aria-label", `${review ? `Try ${tryNumber}, ` : ""}${formatNumber(guess)}: ${band}${hint}`);
  return row;
}

export function questionCard(question: string): HTMLElement {
  return el("h1", "question", question);
}
