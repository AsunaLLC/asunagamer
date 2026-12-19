/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";

const ICONS = {
  arrow: `<path d="M12 5v14M6 13l6 6 6-6"/>`,
} as const;

/** A small stroked icon. Built only from the constants above. */
export function icon(name: keyof typeof ICONS, className = "icon"): HTMLElement {
  const span = el("span", className);
  span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
}

/** A word as letter tiles; the tile at `mark` (if any) is highlighted as the first difference. */
export function letters(word: string, mark = -1): HTMLElement {
  const box = el("span", "word");
  box.setAttribute("aria-hidden", "true");
  [...word.toUpperCase()].forEach((c, i) => box.appendChild(el("span", i === mark ? "ch diff" : "ch", c)));
  return box;
}

/** One row of the dictionary page: a button, so tapping two rows compares them. */
export function pageRow(word: string, opts: { mark?: number; picked?: boolean } = {}): HTMLButtonElement {
  const b = el("button", `row${opts.picked ? " picked" : ""}${(opts.mark ?? -1) >= 0 ? " compared" : ""}`);
  b.type = "button";
  b.appendChild(letters(word, opts.mark));
  b.setAttribute("aria-pressed", String(!!opts.picked));
  return b;
}

/** A new word card: the thing players drag into a gap. */
export function wordCard(word: string, index: number): HTMLButtonElement {
  const b = el("button", "card");
  b.type = "button";
  b.dataset.placeItem = String(index);
  b.appendChild(letters(word));
  b.setAttribute("aria-label", word.toUpperCase());
  return b;
}

/** A clue chip: "R before T". */
export function clueChip(clue: string): HTMLElement {
  const chip = el("li", "clue");
  chip.appendChild(el("b", "clue-letter", clue[0]!.toUpperCase()));
  chip.appendChild(el("span", "clue-word", "before"));
  chip.appendChild(el("b", "clue-letter", clue[1]!.toUpperCase()));
  chip.setAttribute("aria-label", `${clue[0]!.toUpperCase()} comes before ${clue[1]!.toUpperCase()}`);
  return chip;
}

/** The secret alphabet as a row of letter tiles (review only). */
export function alphabet(secret: string): HTMLElement {
  const row = el("p", "alphabet");
  row.setAttribute("aria-label", `Mewtex's alphabet: ${[...secret.toUpperCase()].join(", ")}`);
  for (const c of secret.toUpperCase()) row.appendChild(el("span", "ch", c));
  return row;
}
