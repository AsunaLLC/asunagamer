/** Drawing for Shelf Esteem: the things, the bookcase and the floor, shared by the game and its demo. */
import { el } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";
import {
  type Clues,
  type Color,
  COLS,
  CUBBIES,
  type Kind,
  type Layout,
  type Mark,
  nameOf,
  parseThing,
  ROWS,
  shelfName,
} from "./logic";

const { ink, paper, tangerine, pink, purple, lilac, muted } = PALETTE;
/** Leaf green, for plants and apple leaves only. */
const LEAF = "#9fd38a";

const FILL: Record<Color, string> = { tangerine, pink, purple, lilac };

let uid = 0;

/** A fill for `color`: pink is spotted and purple is striped, so twins differ by more than colour. */
function finish(color: Color): { defs: string; fill: string } {
  const id = `f${++uid}`;
  const base = FILL[color];
  if (color === "pink") {
    return {
      fill: `url(#${id})`,
      defs: `<pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="${base}"/><circle cx="2" cy="2" r="1.5" fill="${paper}"/><circle cx="5.5" cy="5.5" r="1.5" fill="${paper}"/></pattern>`,
    };
  }
  if (color === "purple") {
    return {
      fill: `url(#${id})`,
      defs: `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${base}"/><rect width="2.2" height="6" fill="${paper}" opacity="0.85"/></pattern>`,
    };
  }
  return { fill: base, defs: "" };
}

const line = `stroke="${ink}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;
const thin = `stroke="${ink}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none"`;

/** Each kind in a 48x48 box, painted with `f`. */
const ART: Record<Kind, (f: string) => string> = {
  mug: (f) =>
    `<path d="M33 19 h3 a6 6 0 0 1 0 12 h-3" fill="none" ${line}/><rect x="11" y="14" width="23" height="26" rx="4" fill="${f}" ${line}/><path d="M15 9 q2 2 0 4 M21 8 q2 2 0 4 M27 9 q2 2 0 4" ${thin}/>`,
  yarn: (f) =>
    `<circle cx="23" cy="25" r="14" fill="${f}" ${line}/><path d="M12 19 q11 8 22 -2 M10 27 q13 9 26 -3 M15 35 q9 -6 18 0" ${thin}/><path d="M35 33 q7 3 5 10" ${thin}/>`,
  plant: (f) =>
    `<path d="M24 28 q-12 -4 -12 -16 q12 2 12 16 Z M24 28 q12 -6 13 -18 q-12 3 -13 18 Z" fill="${LEAF}" ${line}/><path d="M13 28 h22 l-3 14 h-16 Z" fill="${f}" ${line}/>`,
  book: (f) =>
    `<rect x="14" y="6" width="20" height="36" rx="2.5" fill="${f}" ${line}/><path d="M19 6 v36" ${thin}/><rect x="22" y="13" width="9" height="6" rx="1" fill="${paper}" ${thin}/>`,
  clock: (f) =>
    `<circle cx="14" cy="12" r="5" fill="${f}" ${line}/><circle cx="34" cy="12" r="5" fill="${f}" ${line}/><path d="M15 37 l-4 6 M33 37 l4 6" ${line}/><circle cx="24" cy="26" r="14" fill="${f}" ${line}/><circle cx="24" cy="26" r="9.5" fill="${paper}" ${thin}/><path d="M24 26 v-6 M24 26 h5" ${thin}/>`,
  fish: (f) =>
    `<path d="M31 24 l12 -9 v18 Z" fill="${f}" ${line}/><ellipse cx="20" cy="24" rx="14" ry="10" fill="${f}" ${line}/><circle cx="13" cy="22" r="2" fill="${ink}"/><path d="M22 18 q3 6 0 12" ${thin}/>`,
  bell: (f) =>
    `<circle cx="24" cy="9" r="3" fill="none" ${line}/><path d="M12 35 q0 -22 12 -23 q12 1 12 23 Z" fill="${f}" ${line}/><rect x="9" y="34" width="30" height="5" rx="2.5" fill="${f}" ${line}/><circle cx="24" cy="42" r="3" fill="${ink}"/>`,
  candle: (f) =>
    `<path d="M24 5 q6 6 0 11 q-6 -5 0 -11 Z" fill="${tangerine}" ${thin}/><rect x="18" y="16" width="12" height="22" rx="2" fill="${f}" ${line}/><rect x="11" y="37" width="26" height="6" rx="3" fill="${paper}" ${line}/>`,
  sock: (f) =>
    `<path d="M17 6 h14 v20 l7 7 a6 6 0 0 1 -6 10 l-13 -6 a6 6 0 0 1 -2 -4 Z" fill="${f}" ${line}/><rect x="17" y="6" width="14" height="6" rx="1.5" fill="${paper}" ${line}/>`,
  teapot: (f) =>
    `<path d="M10 23 a6 6 0 0 0 0 12" fill="none" ${line}/><path d="M34 28 l9 -8" stroke="${ink}" stroke-width="5" stroke-linecap="round"/><path d="M34 28 l9 -8" stroke="${FILL.lilac}" stroke-width="1.5" stroke-linecap="round"/><ellipse cx="23" cy="30" rx="13" ry="11" fill="${f}" ${line}/><path d="M16 20 q7 -8 14 0 Z" fill="${f}" ${line}/><circle cx="23" cy="13" r="2.5" fill="${ink}"/>`,
  mouse: (f) =>
    `<path d="M11 34 q-7 2 -5 9" ${thin}/><path d="M11 35 q1 -16 17 -15 q11 1 11 15 Z" fill="${f}" ${line}/><circle cx="28" cy="18" r="5" fill="${f}" ${line}/><circle cx="33" cy="28" r="1.8" fill="${ink}"/><path d="M39 33 l4 -1 M39 31 l4 -3" ${thin}/>`,
  vase: (f) =>
    `<path d="M18 6 h12 v4 q-3 2 -2 5 q12 7 7 27 h-18 q-5 -20 7 -27 q1 -3 -2 -5 Z" fill="${f}" ${line}/><path d="M18 10 h12" ${thin}/>`,
  lamp: (f) =>
    `<path d="M24 22 v16" ${line}/><path d="M13 23 l6 -16 h10 l6 16 Z" fill="${f}" ${line}/><rect x="14" y="37" width="20" height="6" rx="3" fill="${f}" ${line}/>`,
  hourglass: (f) =>
    `<path d="M15 9 h18 l-8 15 l8 15 h-18 l8 -15 Z" fill="${paper}" ${line}/><path d="M19 37 l5 -8 l5 8 Z M20 12 h8 l-4 7 Z" fill="${muted}"/><rect x="11" y="5" width="26" height="5" rx="2.5" fill="${f}" ${line}/><rect x="11" y="38" width="26" height="5" rx="2.5" fill="${f}" ${line}/>`,
  trophy: (f) =>
    `<path d="M14 11 h-4 q0 9 7 10 M34 11 h4 q0 9 -7 10" fill="none" ${line}/><path d="M21 28 h6 v7 h-6 Z" fill="${f}" ${line}/><path d="M14 7 h20 v9 q0 13 -10 13 q-10 0 -10 -13 Z" fill="${f}" ${line}/><rect x="14" y="34" width="20" height="7" rx="2" fill="${f}" ${line}/>`,
  apple: (f) =>
    `<path d="M24 14 q0 -6 4 -9" ${line}/><path d="M26 10 q7 -6 11 -2 q-5 5 -11 2 Z" fill="${LEAF}" ${thin}/><path d="M24 15 q10 -7 15 3 q4 13 -7 23 q-4 3 -8 1 q-4 2 -8 -1 q-11 -10 -7 -23 q5 -10 15 -3 Z" fill="${f}" ${line}/>`,
};

/** The SVG for a thing, e.g. "mug-pink". */
export function thingSvg(id: string): string {
  const t = parseThing(id);
  if (!t) return "";
  const { defs, fill } = finish(t.color);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${defs ? `<defs>${defs}</defs>` : ""}${ART[t.kind](fill)}</svg>`;
}

const ICON: Record<Mark, string> = {
  right: `<path d="M4 8.5 l3 3 l5 -7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  shelf: `<path d="M2.5 8 h11 M5.5 5 l-3 3 l3 3 M10.5 5 l3 3 l-3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  wrong: `<path d="M4.5 4.5 l7 7 M11.5 4.5 l-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`,
};

export const MARK_WORD: Record<Mark, string> = { right: "right cubby", shelf: "right shelf, wrong cubby", wrong: "wrong" };

export function markBadge(mark: Mark): HTMLElement {
  const badge = el("span", `badge mark-${mark}`);
  badge.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">${ICON[mark]}</svg>`;
  return badge;
}

/** A thing: a draggable button, or a still picture. */
export function thingNode(id: string, opts: { draggable?: boolean; label?: string; clues?: Clues; className?: string } = {}): HTMLElement {
  const node = opts.draggable ? el("button", "thing") : el("span", "thing still");
  if (node instanceof HTMLButtonElement) {
    node.type = "button";
    node.dataset.placeItem = id;
  } else node.setAttribute("role", "img");
  if (opts.className) node.classList.add(...opts.className.split(" "));
  node.dataset.thing = id;
  node.setAttribute("aria-label", opts.label ?? nameOf(id));
  const art = node.appendChild(el("span", "art"));
  art.innerHTML = thingSvg(id); // static SVG built from our own constants
  if (opts.clues) node.appendChild(cluesGlyph(opts.clues));
  return node;
}

/** A little three-shelf sign on a floor thing: its shelf in orange, ruled-out shelves struck through. */
function cluesGlyph(clues: Clues): HTMLElement {
  const glyph = el("span", "clues");
  glyph.setAttribute("aria-hidden", "true");
  if (clues.row === null && clues.out.length === 0) glyph.hidden = true;
  for (let row = 0; row < ROWS; row++) {
    glyph.appendChild(el("i", clues.row === row ? "on" : clues.out.includes(row) ? "out" : ""));
  }
  return glyph;
}

/** "Not on the top shelf." etc., for labels and Mewtex's hints. */
export function cluesText(id: string, clues: Clues): string {
  const name = nameOf(id);
  const cap = name[0]!.toUpperCase() + name.slice(1);
  if (clues.out.length === ROWS) return `${cap}: never on the shelf.`;
  if (clues.row !== null) return `${cap}: ${shelfName(clues.row)}, a cubby you haven't tried.`;
  if (clues.out.length) return `${cap}: not the ${clues.out.map((r) => shelfName(r).replace(" shelf", "")).join(" or ")} shelf.`;
  return `${cap}: no clues yet.`;
}

export interface Cubby {
  thing: string | null;
  /** The thing can be dragged out. */
  draggable?: boolean;
  /** Things can be dropped here. */
  target?: boolean;
  mark?: Mark | null;
  /** Small text under the thing, e.g. "Check 2" in the review. */
  note?: string;
  noteKind?: Mark;
  /** Falls off the shelf (animation). */
  falling?: boolean;
  covered?: boolean;
}

export const cubbyLabel = (c: number) => `${shelfName(Math.floor(c / COLS))}, cubby ${(c % COLS) + 1}`;

/** The bookcase: ROWS shelves of COLS cubbies. Cubbies are drop targets `c<index>`. */
export function bookcase(cubbies: Cubby[], label = "Mewtex's shelf"): HTMLElement {
  const node = el("div", "bookcase");
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", label);
  for (let row = 0; row < ROWS; row++) {
    const shelf = node.appendChild(el("div", "shelf"));
    for (let col = 0; col < COLS; col++) {
      const c = row * COLS + col;
      const cubby = cubbies[c] ?? { thing: null };
      const cell = shelf.appendChild(el("div", "cubby"));
      cell.dataset.cubby = String(c);
      if (cubby.target) cell.dataset.placeTarget = `c${c}`;
      if (cubby.covered) cell.classList.add("covered");
      if (cubby.mark) cell.classList.add(`mark-${cubby.mark}`);
      if (cubby.thing) {
        const mark = cubby.mark ? `, ${MARK_WORD[cubby.mark]}` : "";
        const thing = cell.appendChild(
          thingNode(cubby.thing, { draggable: cubby.draggable, label: `${nameOf(cubby.thing)}, ${cubbyLabel(c)}${mark}`, className: cubby.falling ? "falling" : "" }),
        );
        if (cubby.falling) thing.style.setProperty("--i", String(c));
        if (cubby.mark) cell.appendChild(markBadge(cubby.mark));
      } else if (cubby.target) {
        const slot = cell.appendChild(el("button", "slot"));
        slot.type = "button";
        slot.setAttribute("aria-label", `${cubbyLabel(c)}, empty`);
      } else {
        cell.setAttribute("aria-label", `${cubbyLabel(c)}, empty`);
        cell.setAttribute("role", "img");
      }
      if (cubby.note) cell.appendChild(el("span", `note${cubby.noteKind ? ` mark-${cubby.noteKind}` : ""}`, cubby.note));
    }
  }
  return node;
}

/** The cubbies of a layout, all still. */
export function stillCubbies(layout: Layout, marks?: (Mark | null)[]): Cubby[] {
  return Array.from({ length: CUBBIES }, (_, c) => ({ thing: layout[c] ?? null, mark: marks?.[c] ?? null }));
}

export interface FloorThing {
  id: string;
  draggable: boolean;
  clues?: Clues;
  label?: string;
  /** Lands with a tumble (animation), in this order. */
  landing?: number;
  className?: string;
}

/** The floor under the shelf: a pool of things (drop target "floor"). */
export function floor(things: FloorThing[], opts: { target?: boolean; title?: string; emptyText?: string } = {}): HTMLElement {
  const node = el("div", "floor");
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", opts.title ?? "The floor");
  if (opts.target) {
    node.dataset.placeTarget = "floor";
    node.dataset.placePool = "";
  }
  if (opts.title) node.appendChild(el("p", "floor-title", opts.title));
  const row = node.appendChild(el("div", "floor-things"));
  for (const t of things) {
    const thing = row.appendChild(thingNode(t.id, { draggable: t.draggable, clues: t.clues, label: t.label, className: t.className }));
    if (t.landing !== undefined) {
      thing.classList.add("landing");
      thing.style.setProperty("--i", String(t.landing));
    }
  }
  const empty = opts.emptyText ?? "Nothing left on the floor.";
  if (!things.length && empty) row.appendChild(el("p", "floor-empty", empty));
  return node;
}

/** One check in the log: its marks, sorted, as squares. */
export function checkRow(n: number, marks: Mark[]): HTMLElement {
  const order: Mark[] = ["right", "shelf", "wrong"];
  const sorted = [...marks].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const count = (m: Mark) => marks.filter((x) => x === m).length;
  const row = el("li", "check");
  row.appendChild(el("b", "", `Check ${n}`));
  const squares = row.appendChild(el("span", "squares"));
  squares.setAttribute("aria-hidden", "true");
  for (const m of sorted) squares.appendChild(el("i", `mark-${m}`));
  row.appendChild(el("span", "check-text", `${count("right")} right · ${count("shelf")} shelf · ${count("wrong")} wrong`));
  return row;
}
