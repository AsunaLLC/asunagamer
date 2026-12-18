/** The game's pieces, shared by the live game and the how-to-play demo. */
import { verdictMark, type Verdict } from "@purrhaps/game-kit";
import { element, lives } from "@purrhaps/play";
import { VERDICT_WORDS } from "@purrhaps/theme";
import { accuracy, band, type Band, rounds } from "./logic";

export const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** "Item 2 of 5", one paw per item still to price, the item's name and its unit. */
export function itemCard(name: string, unit: string, index: number) {
  const progress = element("p", `Item ${index + 1} of ${rounds}  `, "gold");
  const left = lives(rounds, index);
  left.setAttribute("aria-label", `${rounds - index} ${rounds - index === 1 ? "item" : "items"} left to price`);
  progress.append(left);
  return [progress, element("h2", name), element("p", unit)];
}

/** The "$ 0.00" price box around an input (or, in the demo, typed text). */
export function priceField(content: HTMLElement) {
  const field = element("label", "$", "price");
  field.append(content);
  return field;
}

export interface Line {
  name: string;
  guess: number;
  price: number;
}

function row(cells: HTMLElement[], className: string, role: string) {
  const node = element("div", "", className);
  node.setAttribute("role", "row");
  for (const cell of cells) cell.setAttribute("role", role);
  node.append(...cells);
  return node;
}

const VERDICT: Record<Band, Verdict> = { spot: "right", close: "close", off: "wrong" };

/** The shared right/close/wrong mark for an accuracy band: paw, ~ or X. */
export function bandMark(b: Band) {
  return verdictMark(VERDICT[b], VERDICT_WORDS[VERDICT[b]]);
}

/** An accuracy pill, its mark in front of the percentage. */
function accuracyPill(score: number) {
  const pill = element("span", "", `acc ${band(score)}`);
  pill.append(bandMark(band(score)), element("span", `${score.toFixed(1)}%`));
  return pill;
}

/** Receipt table: your estimate, the real price and how close you were. */
export function receipt(lines: Line[]) {
  const table = element("div", "", "table");
  table.setAttribute("role", "table");
  table.setAttribute("aria-label", "Your guesses and the real prices");
  table.append(row(["Item", "Guess", "Price", "Accuracy"].map((t) => element("span", t)), "receipt head", "columnheader"),
    ...lines.map(({ name, guess, price }) => {
      const score = accuracy(guess, price);
      return row([element("span", name), element("span", dollars(guess)), element("strong", dollars(price)),
        accuracyPill(score)], "receipt", "cell");
    }));
  return table;
}

/** The finished screen's heading: the review is the receipt below it. */
export function reviewHeading() {
  return element("h2", "Your guesses vs. the real prices", "review-title");
}
