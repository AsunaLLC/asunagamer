/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import type { Mark } from "./logic";

export interface CardOptions {
  position: number;
  label: string;
  mark?: Mark | undefined;
  selected?: boolean;
  /** Revealed value, shown once the game is over. */
  value?: string | undefined;
}

/** Fill a card button (or a plain element, in the demo). */
export function drawCard(node: HTMLElement, o: CardOptions): HTMLElement {
  node.className = `card${o.mark ? ` ${o.mark}` : ""}${o.selected ? " selected" : ""}`;
  node.replaceChildren(el("span", "card-pos", String(o.position)), el("span", "card-label", o.label));
  if (o.value) node.appendChild(el("span", "card-value", o.value));
  return node;
}

export function edgeLabel(text: string, arrow: "▲" | "▼"): HTMLElement {
  return el("p", "edge", `${arrow} ${text}`);
}
