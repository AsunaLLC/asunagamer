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

const { ink, paper, cream, tangerine, pink, purple, lilac, muted } = PALETTE;
/** Leaf green, for the catnip's leaves only (a plant has to read as a plant). */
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
      defs: `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="${base}"/><circle cx="2" cy="2" r="1.7" fill="${paper}"/><circle cx="6" cy="6" r="1.7" fill="${paper}"/></pattern>`,
    };
  }
  if (color === "purple") {
    return {
      fill: `url(#${id})`,
      defs: `<pattern id="${id}" width="6.5" height="6.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6.5" height="6.5" fill="${base}"/><rect width="2.4" height="6.5" fill="${paper}" opacity="0.85"/></pattern>`,
    };
  }
  return { fill: base, defs: "" };
}

const line = `stroke="${ink}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;
const mid = `stroke="${ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
const thin = `stroke="${ink}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" fill="none"`;
const fine = `stroke="${ink}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round" fill="none"`;
/** Darkens the shaded side of a box. */
const shade = `fill="${ink}" opacity="0.2"`;
/** A paw print centred on (x, y). */
const paw = (x: number, y: number) =>
  `<g fill="${ink}"><ellipse cx="${x}" cy="${y}" rx="2.8" ry="2.2"/><circle cx="${x - 3.3}" cy="${y - 3.2}" r="1.2"/><circle cx="${x}" cy="${y - 4.4}" r="1.2"/><circle cx="${x + 3.3}" cy="${y - 3.2}" r="1.2"/></g>`;

/**
 * Each kind in a 48x48 box, painted with `f` (the thing's colour and finish).
 * Every kind has its own silhouette, so colour twins differ only in colour and
 * finish, and different kinds never look alike, even at 40 px. The cat theme is
 * in the objects themselves: things a cat would knock off a shelf.
 */
const ART: Record<Kind, (f: string) => string> = {
  // A mug with cat ears and a face.
  mug: (f) =>
    `<path d="M34 20 h3 a6 6 0 0 1 0 12 h-3" fill="none" ${line}/>` +
    `<path d="M11 17 L12.5 7 L20 13.5 Z M33 17 L31.5 7 L24 13.5 Z" fill="${f}" ${line}/>` +
    `<path d="M13.6 13.5 L14.2 10 L17 12.5 Z M30.4 13.5 L29.8 10 L27 12.5 Z" fill="${paper}"/>` +
    `<rect x="10" y="13" width="24" height="28" rx="5" fill="${f}" ${line}/>` +
    `<circle cx="17" cy="25" r="1.7" fill="${ink}"/><circle cx="27" cy="25" r="1.7" fill="${ink}"/>` +
    `<path d="M20.8 27.6 h2.4 l-1.2 1.4 Z" fill="${ink}" ${fine}/><path d="M19.5 30.5 q1.25 1.6 2.5 0 q1.25 1.6 2.5 0" ${fine}/>` +
    `<path d="M12.5 28 h4 M12.5 31 l4 -1 M31.5 28 h-4 M31.5 31 l-4 -1" ${fine}/>`,
  // A wound ball with a loose end.
  yarn: (f) =>
    `<path d="M33 34 q5 6 9.5 4.5 q3 -1.5 1 -5" ${thin}/>` +
    `<circle cx="22" cy="23" r="15" fill="${f}" ${line}/>` +
    `<ellipse cx="22" cy="23" rx="15" ry="5.5" transform="rotate(-35 22 23)" ${thin}/>` +
    `<ellipse cx="22" cy="23" rx="15" ry="9.5" transform="rotate(-35 22 23)" ${thin}/>` +
    `<ellipse cx="22" cy="23" rx="15" ry="6" transform="rotate(50 22 23)" ${thin}/>`,
  // A pot of catnip.
  catnip: (f) =>
    `<path d="M24 29 V11" ${mid}/>` +
    `<path d="M24 25 q-13 1 -15 -7 q10 -3 15 7 Z M24 20 q12 0 14 -8 q-10 -3 -14 8 Z M24 12 q-7 -2 -6 -9 q7 1 6 9 Z M24 27 q9 -1 11 -6 q-7 -2 -11 6 Z" fill="${LEAF}" ${mid}/>` +
    `<path d="M15 20.5 l5 1 M33 13.5 l-5 3 M21.5 6.5 l1.5 4 M31 22.5 l-3.5 2" ${fine}/>` +
    `<path d="M13 31 h22 l-3 12 h-16 Z" fill="${f}" ${line}/>` +
    `<rect x="10.5" y="27.5" width="27" height="5.5" rx="2" fill="${f}" ${line}/>`,
  // A food bowl heaped with kibble, a fish bone on the front.
  bowl: (f) =>
    `<g fill="${muted}" ${fine}><circle cx="14" cy="25" r="2.6"/><circle cx="19.5" cy="22.5" r="2.6"/><circle cx="25.5" cy="21.5" r="2.6"/><circle cx="31" cy="23" r="2.6"/><circle cx="35" cy="25.8" r="2.6"/><circle cx="17" cy="27" r="2.6"/><circle cx="23" cy="26" r="2.6"/><circle cx="29" cy="26.5" r="2.6"/></g>` +
    `<path d="M5 27 h38 q-1 7 -4.5 11.5 q-2.5 3.5 -6.5 3.5 h-16 q-4 0 -6.5 -3.5 Q6 34 5 27 Z" fill="${f}" ${line}/>` +
    `<path d="M16 34.5 h13 M19 32 v5 M22.5 31.5 v6 M26 32 v5 M29 34.5 l4 -3 v6 Z" ${thin}/><circle cx="14.5" cy="34.5" r="1.8" fill="${ink}"/>`,
  // An alarm clock with cat ears for bells.
  clock: (f) =>
    `<path d="M15 38 l-4 6 M33 38 l4 6" ${line}/>` +
    `<path d="M11 19 L11 5 L21 12 Z M37 19 L37 5 L27 12 Z" fill="${f}" ${line}/>` +
    `<rect x="21" y="6.5" width="6" height="4.5" rx="1.5" fill="${f}" ${mid}/>` +
    `<circle cx="24" cy="26" r="15" fill="${f}" ${line}/>` +
    `<circle cx="24" cy="26" r="10" fill="${paper}" ${thin}/>` +
    `<path d="M24 17.5 v2 M24 32.5 v2 M15.5 26 h2 M30.5 26 h2" ${fine}/>` +
    `<path d="M24 26 V20 M24 26 l4.5 2.5" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/><circle cx="24" cy="26" r="1.5" fill="${ink}"/>`,
  // A stuffed toy fish.
  fish: (f) =>
    `<path d="M33 24 L44 13 q-3 11 0 22 Z" fill="${f}" ${line}/>` +
    `<path d="M15 16 q6 -9 15 -2 Z" fill="${f}" ${line}/>` +
    `<path d="M4 24 q8 -12 22 -10 q9 2 9 10 q0 8 -9 10 q-14 2 -22 -10 Z" fill="${f}" ${line}/>` +
    `<circle cx="11.5" cy="22" r="2.8" fill="${paper}" ${fine}/><circle cx="12" cy="22" r="1.3" fill="${ink}"/>` +
    `<path d="M17.5 17.5 q3.5 6.5 0 13" ${thin}/>` +
    `<path d="M23 19.5 q2 2 0 4 M27.5 18.5 q2 2 0 4 M23 25.5 q2 2 0 4 M27.5 24.5 q2 2 0 4" ${fine}/>`,
  // A collar with a jingle bell.
  bell: (f) =>
    `<ellipse cx="24" cy="14" rx="17" ry="7.5" fill="none" stroke="${ink}" stroke-width="8"/>` +
    `<ellipse cx="24" cy="14" rx="17" ry="7.5" fill="none" stroke="${f}" stroke-width="4.4"/>` +
    `<rect x="4.5" y="10" width="6" height="8" rx="1.5" fill="${paper}" ${mid}/>` +
    `<circle cx="24" cy="25" r="2.6" fill="none" ${mid}/>` +
    `<circle cx="24" cy="35" r="9.5" fill="${f}" ${line}/>` +
    `<path d="M15.5 34 q8.5 3.5 17 0" ${thin}/><path d="M24 36 v6" ${thin}/><circle cx="24" cy="39.5" r="1.7" fill="${ink}"/>` +
    `<path d="M18.5 30 q1.5 -2.5 4.5 -3" stroke="${paper}" stroke-width="1.8" stroke-linecap="round" fill="none"/>`,
  // A grooming brush seen from the side: handle, block, bristles.
  brush: (f) =>
    `<g transform="rotate(-12 24 24)">` +
    `<rect x="2.5" y="17" width="16" height="7" rx="3.5" fill="${f}" ${line}/>` +
    `<path d="M16.5 30 v7 M19.3 30 v8 M22.1 30 v7 M24.9 30 v8 M27.7 30 v7 M30.5 30 v8 M33.3 30 v7 M36.1 30 v8 M38.9 30 v7" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>` +
    `<rect x="14" y="12" width="28" height="13" rx="5" fill="${f}" ${line}/>` +
    `<rect x="15" y="25" width="26" height="5" rx="1.5" fill="${cream}" ${mid}/>` +
    `<circle cx="6.5" cy="20.5" r="1.4" fill="${paper}" ${fine}/></g>`,
  // A sock with a paw print.
  sock: (f) =>
    `<path d="M16 4 h14 v19 l8 7 a6.5 6.5 0 0 1 -6 11 l-14 -6.5 a6 6 0 0 1 -3 -5 Z" fill="${f}" ${line}/>` +
    `<rect x="16" y="4" width="14" height="7" rx="1.5" fill="${paper}" ${line}/>` +
    `<path d="M20 6 v3 M23 6 v3 M26 6 v3" ${fine}/>` +
    paw(24.5, 28),
  // A teapot with a cat-head knob.
  teapot: (f) =>
    `<path d="M11 24 a7 7 0 0 0 0 13" fill="none" ${line}/>` +
    `<path d="M34 31 q6 -2 9 -11" fill="none" stroke="${ink}" stroke-width="6.5" stroke-linecap="round"/><path d="M34 31 q6 -2 9 -11" fill="none" stroke="${f}" stroke-width="2.8" stroke-linecap="round"/>` +
    `<ellipse cx="23" cy="31" rx="13.5" ry="11" fill="${f}" ${line}/>` +
    `<path d="M10.5 33 q12.5 5 25 0" ${thin}/>` +
    `<path d="M14 22.5 q9 -9 18 0 Z" fill="${f}" ${line}/>` +
    `<path d="M20.2 13.6 l0.5 -5 l3 2.6 Z M26.8 13.6 l-0.5 -5 l-3 2.6 Z" fill="${f}" ${mid}/><circle cx="23.5" cy="14.5" r="3.4" fill="${f}" ${mid}/>`,
  // A toy mouse on a string.
  mouse: (f) =>
    `<path d="M9 36 q-6 1 -6.5 -4.5 q-0.5 -4 -3 -5.5" ${thin}/>` +
    `<circle cx="21" cy="16.5" r="6.5" fill="${f}" ${line}/><circle cx="21" cy="16.5" r="3.2" fill="${paper}"/>` +
    `<path d="M7 37 q-1 -16 14 -18 q11 -1 24 15 q1.5 2 -1 3 Z" fill="${f}" ${line}/>` +
    `<path d="M12 31 q4 -8 11 -9.5" stroke="${ink}" stroke-width="1.2" stroke-dasharray="1.8 1.8" fill="none"/>` +
    `<circle cx="31" cy="26" r="2" fill="${ink}"/><circle cx="44.5" cy="35.5" r="2" fill="${ink}"/>` +
    `<path d="M39 31.5 l5.5 -3 M39.5 33.5 l6 -0.5" ${fine}/>`,
  // A vase with a crack: the cat got to it before.
  vase: (f) =>
    `<path d="M18 5 h12 v4 q-2.5 2.5 -1.5 6 q11 7 7 27 q-0.5 2 -2.5 2 h-18 q-2 0 -2.5 -2 q-4 -20 7 -27 q1 -3.5 -1.5 -6 Z" fill="${f}" ${line}/>` +
    `<path d="M16.5 5 h15" ${line}/>` +
    `<path d="M14.5 22 q9.5 3 19 0 M13 36 q11 3 22 0" ${thin}/>` +
    `<path d="M32 24.5 l-3 4 l2.5 2 l-3 4" ${thin}/>`,
  // A feather wand toy.
  feather: (f) =>
    `<path d="M7 44 L28 19" stroke="${ink}" stroke-width="4.5" stroke-linecap="round"/><path d="M7 44 L28 19" stroke="${cream}" stroke-width="1.8" stroke-linecap="round"/>` +
    `<path d="M6.5 44.5 L11 39" stroke="${ink}" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M28 17 q-9 -6 -7 -15 q9 4 7 15 Z M29 18 q1 -13 14 -15 q-2 12 -14 15 Z M30 19 q11 -3 16 5 q-10 5 -16 -5 Z" fill="${f}" ${mid}/>` +
    `<path d="M28 17 l-5.5 -12.5 M29 18 l11.5 -12.5 M30 19 l13.5 4" ${fine}/>` +
    `<circle cx="28.5" cy="18.5" r="2.4" fill="${ink}"/>`,
  // A scratching post with a dangling ball.
  post: (f) =>
    `<rect x="6" y="38" width="36" height="7" rx="2.5" fill="${f}" ${line}/>` +
    `<rect x="17" y="12" width="14" height="27" fill="${cream}" ${line}/>` +
    `<path d="M17 17 l14 -3 M17 21.5 l14 -3 M17 26 l14 -3 M17 30.5 l14 -3 M17 35 l14 -3" ${fine}/>` +
    `<rect x="10" y="6" width="28" height="7" rx="2.5" fill="${f}" ${line}/>` +
    `<path d="M35 13 v9" ${thin}/><circle cx="35" cy="25" r="3.3" fill="${f}" ${mid}/>`,
  // A milk carton with a cat on the label.
  milk: (f) =>
    `<path d="M31 17 l7 -4 v25 l-7 5 Z" fill="${f}" ${line}/><path d="M31 17 l7 -4 v25 l-7 5 Z" ${shade}/>` +
    `<path d="M31 17 l-5 -9 l7 -3.5 l5 8.5 Z" fill="${f}" ${line}/><path d="M31 17 l-5 -9 l7 -3.5 l5 8.5 Z" ${shade}/>` +
    `<rect x="11" y="17" width="20" height="26" fill="${f}" ${line}/>` +
    `<path d="M11 17 l5 -9 h10 l5 9 Z" fill="${f}" ${line}/>` +
    `<rect x="14" y="23" width="14" height="14" rx="2" fill="${paper}" ${thin}/>` +
    `<path d="M17.7 29.5 l0.3 -4.2 l2.8 2.2 Z M24.3 29.5 l-0.3 -4.2 l-2.8 2.2 Z" fill="${ink}"/><circle cx="21" cy="31" r="3.4" fill="${ink}"/>`,
  // A cardboard box with a cat's ears poking out.
  box: (f) =>
    `<path d="M7 21 l10 -6 h24 l-10 6 Z" fill="${ink}"/>` +
    `<path d="M14.5 20.5 l2 -12 l7 8.5 Z M25.5 18.5 l3 -11.5 l6 8.5 Z" fill="${cream}" ${mid}/>` +
    `<path d="M16.6 16.5 l0.8 -4.5 l2.8 3.3 Z M28 15.5 l1.2 -4.3 l2.3 3.2 Z" fill="${pink}"/>` +
    `<path d="M31 21 l10 -6 v21 l-10 6 Z" fill="${f}" ${line}/><path d="M31 21 l10 -6 v21 l-10 6 Z" ${shade}/>` +
    `<rect x="7" y="21" width="24" height="21" fill="${f}" ${line}/>` +
    `<path d="M7 21 l-5 -6.5 l10 -5 l5 5.5 Z M31 21 l10 -6 l4 5.5 l-10 6 Z" fill="${f}" ${line}/>` +
    `<rect x="16.5" y="21" width="5" height="10" fill="${paper}" opacity="0.9" ${fine}/>`,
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

export const MARK_WORD: Record<Mark, string> = { right: "right spot", shelf: "right shelf, wrong spot", wrong: "wrong" };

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
  if (clues.row !== null) return `${cap}: ${shelfName(clues.row)}, a spot you haven't tried.`;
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

export const cubbyLabel = (c: number) => `${shelfName(Math.floor(c / COLS))}, spot ${(c % COLS) + 1}`;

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
  row.appendChild(el("span", "check-text", `${count("right")} right · ${count("shelf")} right shelf · ${count("wrong")} wrong`));
  return row;
}
