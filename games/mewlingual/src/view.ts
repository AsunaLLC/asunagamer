/** Mewlingual's pieces, shared by the game and its intro demo. */
import { el } from "@purrhaps/game-kit";
import { catTokens, english, isEnding, type Puzzle, type Sentence } from "./language";

const CHECK_SVG =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 8.5 6.5 12 13 4.5"/></svg>';
const CROSS_SVG =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8"/></svg>';

/** A right/wrong mark: colour plus a tick or a cross. */
export function mark(right: boolean, label?: string): HTMLElement {
  const m = el("span", `mark ${right ? "hit" : "miss"}`);
  m.innerHTML = right ? CHECK_SVG : CROSS_SVG; // static SVG
  m.setAttribute("role", "img");
  m.setAttribute("aria-label", label ?? (right ? "right" : "wrong"));
  return m;
}

/** One tile's face: a word, or an ending with its hyphen. */
export function tileFace(tile: string, className = ""): HTMLElement {
  const t = el("span", `tile ${isEnding(tile) ? "ending" : "word"} ${className}`.trim(), tile);
  t.dataset.tile = tile;
  return t;
}

/**
 * A cat-language line: endings sit on the word before them. With `tappable`, each piece
 * is a button (tap to light up everywhere it turns up).
 */
export function catLine(tokens: readonly string[], tappable = false): HTMLElement {
  const line = el("p", "cat-line");
  line.setAttribute("lang", "x-mewtex");
  let word: HTMLElement | null = null;
  for (const t of tokens) {
    if (!isEnding(t) || !word) word = line.appendChild(el("span", "cat-word"));
    if (tappable) {
      const b = word.appendChild(el("button", `piece ${isEnding(t) ? "ending" : "word"}`, t));
      b.type = "button";
      b.dataset.tile = t;
      b.setAttribute("aria-pressed", "false");
      b.setAttribute("aria-label", `${t}: show where it turns up`);
    } else word.appendChild(tileFace(t, "piece"));
  }
  return line;
}

/** An example: the cat line over its English. */
export function exampleCard(p: Puzzle, s: Sentence, tappable = false): HTMLElement {
  const card = el("li", "example");
  card.appendChild(catLine(catTokens(p.grammar, s), tappable));
  card.appendChild(el("p", "en-line", english(p, s)));
  return card;
}

/** A tile that can be dragged (from the tray or a line). */
export function dragTile(tile: string, id: string, label: string): HTMLButtonElement {
  const b = el("button", `tile ${isEnding(tile) ? "ending" : "word"}`, tile);
  b.type = "button";
  b.dataset.placeItem = id;
  b.dataset.tile = tile;
  b.setAttribute("aria-label", label);
  return b;
}

export function pointsChip(points: number): HTMLElement {
  return el("span", `points p${points}`, `${points} ${points === 1 ? "point" : "points"}`);
}
