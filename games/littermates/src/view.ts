/** DOM pieces shared by the game and its how-to-play demo. */
import { el, onDarkFill, verdictMark, verdictOf } from "@purrhaps/game-kit";
import type { Mark, Pick, Round, Species } from "./logic";

export type CardState = "idle" | "selected" | "kin" | "dim";

/** A tappable species card: common name, scientific name underneath. */
export function speciesCard(species: Species): HTMLButtonElement {
  const card = el("button", "card");
  card.type = "button";
  card.appendChild(el("span", "card-name", species.name));
  card.append(" "); // a word break for screen readers; the flex card doesn't render it
  card.appendChild(el("span", "card-latin", species.latin));
  card.appendChild(el("span", "card-marks"));
  return card;
}

/**
 * `marks` are the results of this round's guesses that included this card,
 * shown as small paws (in the pair) and Xs (not the pair) so the clues sit where
 * the player reasons, never by colour alone.
 */
export function setCardState(
  card: HTMLButtonElement,
  species: Species,
  state: CardState,
  locked: boolean,
  marks: readonly Mark[] = [],
) {
  card.className = `card ${state}`;
  card.disabled = locked;
  card.setAttribute("aria-pressed", String(state === "selected"));
  const note = state === "selected" ? ", selected" : state === "kin" ? ", one of the closest pair" : "";
  const clues = marks.length ? `, in ${marks.length} earlier ${marks.length === 1 ? "guess" : "guesses"}: ${marks.map((m) => MARK_TEXT[m]).join(", ")}` : "";
  card.setAttribute("aria-label", `${species.name}, ${species.latin}${note}${clues}`);
  // Selected (ink) and kin (purple) cards are dark: their marks draw in paper.
  onDarkFill(card, state === "selected" || state === "kin");
  card.querySelector(".card-marks")?.replaceChildren(...marks.map((m) => verdictMark(verdictOf(m === "hit"))));
}

/** The marks of every guess in `picks` that included species `i`. */
export function marksFor(i: number, picks: readonly Pick[], marks: readonly Mark[]): Mark[] {
  return picks.flatMap((p, k) => (p.includes(i) ? [marks[k] ?? "miss"] : []));
}

/** Once a round is over, the closest pair lights up and the rest fade. */
export function revealState(round: Round, i: number): CardState {
  return i === round.tree[0] || i === round.tree[1] ? "kin" : "dim";
}

export const MARK_TEXT: Record<Mark, string> = {
  hit: "correct",
  miss: "not the pair",
};

/** A small square in the mark's colour, the on-screen twin of the share grid. */
export function markSquare(mark: Mark): HTMLElement {
  const s = el("span", `mark ${mark}`);
  s.setAttribute("aria-hidden", "true");
  return s;
}

/** A row of squares, one per guess. */
export function markRow(marks: readonly Mark[], label: string): HTMLElement {
  const row = el("span", "marks");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", label);
  for (const m of marks) row.appendChild(markSquare(m));
  return row;
}

export function pairText(round: Round, pick: Pick): string {
  return pick.map((i) => round.species[i]?.name ?? "").join(" + ");
}

/** One line per guess: the pair and what it told you. */
export function guessLog(round: Round, picks: readonly Pick[], marks: readonly Mark[]): HTMLElement {
  const list = el("ol", "log");
  list.setAttribute("aria-label", "Your guesses this round");
  picks.forEach((p, k) => {
    const mark = marks[k] ?? "miss";
    const item = list.appendChild(el("li", `log-row ${mark}`));
    item.appendChild(markSquare(mark));
    item.appendChild(el("span", "log-pair", pairText(round, p)));
    item.appendChild(el("span", "log-note", MARK_TEXT[mark]));
  });
  return list;
}

const SVG = "http://www.w3.org/2000/svg";

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent?: Element) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  parent?.appendChild(node);
  return node;
}

/** The round's family tree, (((kin, kin), next), outsider), drawn as a cladogram. */
export function treeDiagram(round: Round): HTMLElement {
  const wrap = el("figure", "tree");
  const order = round.tree.slice(0, 4);
  const names = order.map((i) => round.species[i]?.name ?? "");
  wrap.setAttribute("role", "img");
  wrap.setAttribute(
    "aria-label",
    `Family tree, ${round.clade}: ${names[0]} and ${names[1]} are closest, then ${names[2]}, then ${names[3]}.`,
  );

  const row = 24;
  const top = 14;
  const tip = 142;
  const y = order.map((_, k) => top + k * row);
  const [y0, y1, y2, y3] = y as [number, number, number, number];
  const yKin = (y0 + y1) / 2;
  const yNext = (yKin + y2) / 2;
  const yRoot = (yNext + y3) / 2;
  const xKin = 108;
  const xNext = 70;
  const xRoot = 32;

  const root = svg("svg", { viewBox: `0 0 320 ${top * 2 + row * 3}`, "aria-hidden": "true" });
  const ink = svg("g", { class: "branch" }, root);
  const purple = svg("g", { class: "branch kin" }, root);
  const line = (g: Element, x1: number, y1: number, x2: number, y2: number) => svg("line", { x1, y1, x2, y2 }, g);

  line(ink, 10, yRoot, xRoot, yRoot);
  line(ink, xRoot, yNext, xRoot, y3);
  line(ink, xRoot, yNext, xNext, yNext);
  line(ink, xRoot, y3, tip, y3);
  line(ink, xNext, yKin, xNext, y2);
  line(ink, xNext, yKin, xKin, yKin);
  line(ink, xNext, y2, tip, y2);
  line(purple, xKin, y0, xKin, y1);
  line(purple, xKin, y0, tip, y0);
  line(purple, xKin, y1, tip, y1);
  svg("circle", { cx: xKin, cy: yKin, r: 4.5, class: "node" }, root);

  order.forEach((_, k) => {
    const label = svg("text", { x: tip + 10, y: y[k] ?? 0, class: k < 2 ? "leaf kin" : "leaf" }, root);
    label.textContent = names[k] ?? "";
  });

  wrap.appendChild(root);
  const caption = wrap.appendChild(el("figcaption", "tree-clade"));
  caption.appendChild(el("b", "", round.clade));
  caption.appendChild(document.createTextNode(" · who split off first"));
  return wrap;
}
