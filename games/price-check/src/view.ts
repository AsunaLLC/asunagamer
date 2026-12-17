/** The game's pieces, shared by the live game and the how-to-play demo. */
import { element, lives } from "@purrhaps/play";
import { pickLine } from "@purrhaps/theme";
import { accuracy, band, PASS_ACCURACY, rounds, summarize } from "./logic";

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

/** Receipt table: your estimate, the real price and how close you were. */
export function receipt(lines: Line[]) {
  const table = element("div", "", "table");
  table.setAttribute("role", "table");
  table.setAttribute("aria-label", "Your guesses and the real prices");
  table.append(row(["Item", "Guess", "Price", "Accuracy"].map((t) => element("span", t)), "receipt head", "columnheader"),
    ...lines.map(({ name, guess, price }) => {
      const score = accuracy(guess, price);
      return row([element("span", name), element("span", dollars(guess)), element("strong", dollars(price)),
        element("span", `${score.toFixed(1)}%`, `acc ${band(score)}`)], "receipt", "cell");
    }));
  return table;
}

/** Big score line plus whether it reached the pass mark. */
export function scoreLine(guesses: number[], prices: number[]) {
  const { outcome, scoreLabel } = summarize(guesses, prices);
  return [
    element("p", scoreLabel, "score"),
    element("p", `${outcome === "won" ? "You win" : "You lose"}: ${PASS_ACCURACY}% average needed to win.`, "verdict"),
  ];
}

/** The finished receipt header: Mewtex's reaction and your score. */
export function finalCard(guesses: number[], prices: number[], seed: number) {
  const { outcome } = summarize(guesses, prices);
  return [element("h2", pickLine(outcome, seed), "line"), ...scoreLine(guesses, prices)];
}
