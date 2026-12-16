/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import type { Hints } from "./logic";

/**
 * The clue words around a knot that shows what's known about the answer.
 * Clues from index `freshFrom` on animate in; earlier ones are already on screen.
 */
export function threadBoard(h: Hints, answer?: string, freshFrom = 0): HTMLElement {
  const board = el("div", "thread");
  const clues = board.appendChild(el("ul", "clues"));
  clues.setAttribute("aria-label", "Clues");
  h.clues.forEach((c, i) => clues.appendChild(el("li", i >= freshFrom ? "clue fresh" : "clue", c)));
  const knot = board.appendChild(el("div", `knot${answer ? " solved" : ""}`));
  if (answer) knot.appendChild(el("span", "knot-word", answer.toUpperCase()));
  else if (h.length !== null) {
    const blanks = knot.appendChild(el("span", "blanks"));
    blanks.setAttribute("aria-label", `${h.length} letters${h.first ? `, starting with ${h.first}` : ""}`);
    for (let i = 0; i < h.length; i++) blanks.appendChild(el("span", "blank", i === 0 && h.first ? h.first : ""));
  } else knot.appendChild(el("span", "knot-word", "?"));
  return board;
}
