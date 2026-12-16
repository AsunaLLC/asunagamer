/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { formatNumber, judge } from "./logic";

const BAND: Record<string, string> = { hit: "Within 5%", near: "Within 25%", miss: "More than 25% off" };

export function guessRow(guess: number, answer: number, unit: string): HTMLElement {
  const { mark, direction } = judge(guess, answer);
  const row = el("li", `guess ${mark}`);
  row.appendChild(el("span", "guess-value", `${formatNumber(guess)}${unit ? ` ${unit}` : ""}`));
  row.appendChild(el("span", "guess-band", BAND[mark]));
  const arrow = mark === "hit" ? "✓" : direction === "higher" ? "↑" : "↓";
  row.appendChild(el("span", "guess-arrow", arrow));
  const hint = mark === "hit" ? "" : direction === "higher" ? ", the answer is higher" : ", the answer is lower";
  row.setAttribute("aria-label", `${formatNumber(guess)}: ${BAND[mark]}${hint}`);
  return row;
}

export function questionCard(question: string): HTMLElement {
  return el("h1", "question", question);
}
