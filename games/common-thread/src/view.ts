/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { type Hints, splitLink } from "./logic";

/**
 * The clue words around a knot that shows what's known about the answer.
 * Clues from index `freshFrom` on animate in; earlier ones are already on screen.
 * With the answer and `links`, each clue also shows the phrase it makes with the answer.
 * `missed` shows the answer as revealed rather than found.
 */
export function threadBoard(h: Hints, answer?: string, freshFrom = 0, links?: string[], missed = false): HTMLElement {
  const board = el("div", "thread");
  const clues = board.appendChild(el("ul", "clues"));
  clues.setAttribute("aria-label", "Clues");
  h.clues.forEach((c, i) => {
    const link = answer ? links?.[i] : undefined;
    const clue = clues.appendChild(el("li", i >= freshFrom ? "clue fresh" : "clue", link ? "" : c));
    if (!link || !answer) return;
    clue.classList.add("linked");
    clue.appendChild(el("span", "clue-word", c));
    const [before, match, after] = splitLink(link, c, answer);
    const phrase = clue.appendChild(el("span", "clue-link"));
    phrase.append(before, el("b", "", match), after);
  });
  const knot = board.appendChild(el("div", `knot${answer ? (missed ? " revealed" : " solved") : ""}`));
  if (answer) knot.appendChild(el("span", "knot-word", answer.toUpperCase()));
  else if (h.length !== null) {
    const blanks = knot.appendChild(el("span", "blanks"));
    blanks.setAttribute("role", "img");
    blanks.setAttribute("aria-label", `${h.length} letters${h.first ? `, starting with ${h.first}` : ""}`);
    for (let i = 0; i < h.length; i++) blanks.appendChild(el("span", "blank", i === 0 && h.first ? h.first : ""));
  } else {
    const unknown = knot.appendChild(el("span", "knot-word", "?"));
    unknown.setAttribute("role", "img");
    unknown.setAttribute("aria-label", "The hidden word");
  }
  return board;
}
