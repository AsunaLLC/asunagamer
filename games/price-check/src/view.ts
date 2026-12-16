/** The game's pieces, shared by the live game and the how-to-play demo. */
import { element, lives } from "@purrhaps/play";
import { pickLine } from "@purrhaps/theme";
import { accuracy, band, PASS_ACCURACY, rounds, summarize } from "./logic";

export const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** "Item 2 of 5", paw lives, the item's name and its unit. */
export function itemCard(name: string, unit: string, index: number) {
  const progress = element("p", `Item ${index + 1} of ${rounds}  `, "gold");
  progress.append(lives(rounds, index));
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
  table.setAttribute("aria-label", "Your receipt");
  table.append(row(["Item", "Yours", "Actual", "Score"].map((t) => element("span", t)), "receipt head", "columnheader"),
    ...lines.map(({ name, guess, price }) => {
      const score = accuracy(guess, price);
      return row([element("span", name), element("span", dollars(guess)), element("strong", dollars(price)),
        element("span", `${score.toFixed(1)}%`, `acc ${band(score)}`)], "receipt", "cell");
    }));
  return table;
}

/** Big score line plus whether it beat Mewtex's bar. */
export function scoreLine(guesses: number[], prices: number[]) {
  const { outcome, scoreLabel } = summarize(guesses, prices);
  return [
    element("p", scoreLabel, "score"),
    element("p", outcome === "won" ? `Beat Mewtex's ${PASS_ACCURACY}% bar.` : `Mewtex's bar was ${PASS_ACCURACY}%.`, "verdict"),
  ];
}

/** The finished receipt header: Mewtex's reaction, your score and spent paws. */
export function finalCard(guesses: number[], prices: number[], seed: number) {
  const { outcome } = summarize(guesses, prices);
  return [element("h2", pickLine(outcome, seed), "line"), ...scoreLine(guesses, prices), lives(rounds, rounds)];
}
