/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { closestIndex, formatNumber, judge, type Mark, offBy, type Question, solved } from "./logic";

const BAND: Record<Mark, string> = { hit: "Within 5%", near: "Within 25%", miss: "More than 25% off" };

// Static SVG icons (no emoji or symbol glyphs on screen); stroked in the row's ink colour.
const icon = (d: string) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICONS = {
  hit: icon("M3 8.5l3.2 3.2L13 4.8"),
  higher: icon("M8 13V3M3.5 7.5L8 3l4.5 4.5"),
  lower: icon("M8 3v10M3.5 8.5L8 13l4.5-4.5"),
};

export function withUnit(n: number, unit: string, precise = false): string {
  return `${formatNumber(n, precise)}${unit ? ` ${unit}` : ""}`;
}

/** Pass `tryNumber` once the question is over: the row then shows its try and exactly how far off it was. */
export function guessRow(guess: number, answer: number, unit: string, tryNumber?: number): HTMLElement {
  const { mark, direction } = judge(guess, answer);
  const review = tryNumber !== undefined;
  const row = el("li", `guess ${mark}`);
  if (review) row.appendChild(el("span", "guess-try", String(tryNumber)));
  row.appendChild(el("span", "guess-value", withUnit(guess, unit)));
  const band = review ? offBy(guess, answer) : BAND[mark];
  row.appendChild(el("span", "guess-band", band));
  const arrow = row.appendChild(el("span", "guess-arrow"));
  arrow.innerHTML = mark === "hit" ? ICONS.hit : direction === "higher" ? ICONS.higher : ICONS.lower;
  const hint = review || mark === "hit" ? "" : direction === "higher" ? ", the answer is higher" : ", the answer is lower";
  row.setAttribute("aria-label", `${review ? `Try ${tryNumber}, ` : ""}${formatNumber(guess)}: ${band}${hint}`);
  return row;
}

/**
 * One question's answer card: the answer, how your guesses did and the source. With `full` (the
 * finished review) it also repeats the question and lists every guess in order.
 */
export function summary(q: Question, guesses: readonly number[], label: string, full = false): HTMLElement {
  const card = el("section", "reveal");
  card.appendChild(el("p", "answer-label", label));
  if (full) card.appendChild(el("p", "review-question", q.question));
  card.appendChild(el("p", "answer", withUnit(q.answer, q.unit, true)));
  let verdict = "Not reached.";
  if (solved(guesses, q.answer)) {
    const hit = guesses[guesses.length - 1]!;
    const n = guesses.length;
    verdict = `Solved in ${n} ${n === 1 ? "try" : "tries"}: ${withUnit(hit, q.unit)}, ${offBy(hit, q.answer).toLowerCase()}.`;
  } else if (guesses.length) {
    const best = guesses[closestIndex(guesses, q.answer)]!;
    verdict = `Not solved. Closest: ${withUnit(best, q.unit)}, ${offBy(best, q.answer).toLowerCase()}.`;
  }
  card.appendChild(el("p", "verdict", verdict));
  if (q.source) card.appendChild(el("p", "source", `Source: ${q.source}`));
  if (full && guesses.length) {
    const list = card.appendChild(el("ol", "guesses"));
    list.setAttribute("aria-label", "Your guesses");
    list.append(...guesses.map((g, i) => guessRow(g, q.answer, q.unit, i + 1)));
  }
  return card;
}

/** The plain counter beside the paw icons. */
export function triesLeft(left: number): string {
  return `${left} ${left === 1 ? "try" : "tries"} left`;
}

export function questionCard(question: string): HTMLElement {
  return el("h1", "question", question);
}
