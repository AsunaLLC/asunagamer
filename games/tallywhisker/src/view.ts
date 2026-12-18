/** Render pieces shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import type { UnitPrefs } from "@purrhaps/sdk/units";
import { formatQuantity } from "@purrhaps/sdk/units";
import { type Card, cardsOf, type Puzzle, type Stack, stackTotal, TOLERANCE, verdictOf } from "./logic";

export const ARROW_SVG = {
  up: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2 14 9H10v5H6V9H2z" fill="currentColor"/></svg>',
  down: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14 2 7h4V2h4v5h4z" fill="currentColor"/></svg>',
  hit: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8.5 6 12.5 14 3.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

export function icon(svg: string): HTMLElement {
  const node = el("span", "icon");
  node.innerHTML = svg; // static constants only
  return node;
}

export const qty = (value: number, puzzle: Pick<Puzzle, "unit">, units: UnitPrefs) => formatQuantity(value, puzzle.unit, units);

/** A card in the tray or on the stack: name, what is measured, and its size or a secret mark. */
export function cardNode(card: Card, puzzle: Pick<Puzzle, "unit">, units: UnitPrefs, opts: { id?: string; compact?: boolean; reveal?: boolean } = {}): HTMLElement {
  const node = el(opts.id ? "button" : "div", `card${opts.compact ? " compact" : ""}${card.shown ? " shown" : " secret"}`);
  if (node instanceof HTMLButtonElement) node.type = "button";
  if (opts.id) node.dataset.placeItem = opts.id;
  const text = node.appendChild(el("span", "card-text"));
  text.appendChild(el("span", "card-label", card.label));
  if (!opts.compact) text.appendChild(el("span", "card-detail", card.detail));
  const known = card.shown || opts.reveal;
  node.appendChild(el("span", `card-size${known ? "" : " hidden-size"}`, known ? qty(card.value, puzzle, units) : "?"));
  node.setAttribute("aria-label", `${card.label}, ${card.detail}: ${known ? qty(card.value, puzzle, units) : "secret size"}`);
  return node;
}

/** The target: what to match, and the band a measured stack must land in. */
export function targetNode(puzzle: Puzzle, units: UnitPrefs): HTMLElement {
  const node = el("section", "target");
  node.setAttribute("aria-label", "Target");
  node.appendChild(el("span", "target-kicker", "Target"));
  node.appendChild(el("span", "target-label", puzzle.target.label));
  node.appendChild(el("span", "target-detail", puzzle.target.detail));
  node.appendChild(el("span", "target-size", qty(puzzle.target.value, puzzle, units)));
  const lo = puzzle.target.value * (1 - TOLERANCE);
  const hi = puzzle.target.value * (1 + TOLERANCE);
  node.appendChild(el("span", "target-band", `Win: a stack from ${qty(lo, puzzle, units)} to ${qty(hi, puzzle, units)}`));
  return node;
}

/** "Eiffel Tower + CN Tower" */
export function stackNames(puzzle: Puzzle, stack: Stack): string {
  return cardsOf(stack)
    .map((i) => puzzle.cards[i]!.label)
    .join(" + ");
}

/** One measure: which cards, their total, and how far from the target. */
export function measureRow(puzzle: Puzzle, stack: Stack, n: number, units: UnitPrefs): HTMLElement {
  const v = verdictOf(puzzle, stack);
  const kind = v.kind === "hit" ? "hit" : v.percent <= 10 ? "near" : "miss";
  const row = el("li", `measure ${kind}`);
  row.appendChild(el("span", "measure-n", String(n)));
  const body = row.appendChild(el("span", "measure-body"));
  body.appendChild(el("span", "measure-cards", stackNames(puzzle, stack)));
  const out = body.appendChild(el("span", "measure-out"));
  out.appendChild(el("span", "measure-total", qty(stackTotal(puzzle, stack), puzzle, units)));
  const verdict = out.appendChild(el("span", "measure-verdict"));
  verdict.append(icon(v.kind === "hit" ? ARROW_SVG.hit : v.kind === "over" ? ARROW_SVG.up : ARROW_SVG.down), v.kind === "hit" ? "On target" : `${v.percent}% ${v.kind}`);
  return row;
}

/** What the stack holds so far: the shown sizes added up, plus how many secret ones. */
export function stackSummary(puzzle: Puzzle, stack: Stack, units: UnitPrefs): string {
  const cards = cardsOf(stack).map((i) => puzzle.cards[i]!);
  if (cards.length === 0) return "Empty. Drag cards here.";
  const shown = cards.filter((c) => c.shown);
  const secret = cards.length - shown.length;
  const parts: string[] = [];
  if (shown.length) parts.push(qty(shown.reduce((s, c) => s + c.value, 0), puzzle, units));
  if (secret) parts.push(`${secret} secret ${secret === 1 ? "size" : "sizes"}`);
  return `${cards.length} ${cards.length === 1 ? "card" : "cards"}: ${parts.join(" + ")}`;
}
