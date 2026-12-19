/** Drawing helpers shared by the game and its how-to-play demo. */
import { el, verdictMark } from "@purrhaps/game-kit";
import { PLACE_VERDICT } from "@purrhaps/play/order";
import type { Mark } from "./logic";

// Small inline icons, so no on-screen text relies on emoji or symbol fonts.
const ICONS = {
  up: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 11 8 5l5 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5l5 6 5-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, className = "icon"): HTMLElement {
  const span = el("span", className);
  span.innerHTML = ICONS[name]; // static markup from this file
  return span;
}

export interface CardOptions {
  position: number;
  label: string;
  mark?: Mark | undefined;
  selected?: boolean;
  /** Revealed value, shown once the game is over. */
  value?: string | undefined;
  /** Where the player had this item (e.g. "4th"), or true if they had it right. Shown once the game is over. */
  yours?: string | true | undefined;
}

/** Fill a card (a plain element in both the game and the demo). */
export function drawCard(node: HTMLElement, o: CardOptions): HTMLElement {
  node.className = `card${o.mark ? ` ${o.mark}` : ""}${o.selected ? " selected" : ""}`;
  node.replaceChildren(el("span", "card-pos", String(o.position)), el("span", "card-label", o.label));
  if (o.value) node.appendChild(el("span", "card-value", o.value));
  if (o.yours) {
    const chip = node.appendChild(el("span", "card-yours"));
    chip.append(verdictMark(PLACE_VERDICT[o.mark ?? (o.yours === true ? "hit" : "miss")]));
    if (o.yours !== true) chip.append(o.yours);
    chip.setAttribute("aria-hidden", "true");
  }
  return node;
}

export function edgeLabel(text: string, end: "top" | "bottom"): HTMLElement {
  const p = el("p", "edge");
  p.append(icon(end === "top" ? "up" : "down"), document.createTextNode(text));
  return p;
}

/** One submission's marks as a row of paws and red Xs (on screen; the share text uses emoji). */
export function markRow(marks: Mark[]): HTMLElement {
  const row = el("div", "history-row");
  for (const m of marks) row.appendChild(verdictMark(PLACE_VERDICT[m])).classList.add("history-dot");
  return row;
}
