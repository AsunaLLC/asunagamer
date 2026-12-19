/** Drawing the garden. Used by the game and by the how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { PALETTE, PAW_SVG } from "@purrhaps/theme";
import { CELLS, colOf, rowOf, SIZE } from "./logic";

const SVG = "http://www.w3.org/2000/svg";

const FLAP_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="3" fill="${PALETTE.paper}" stroke="${PALETTE.ink}" stroke-width="2"/><path d="M7 21v-8a5 5 0 0 1 10 0v8" fill="${PALETTE.lilac}" stroke="${PALETTE.ink}" stroke-width="2"/></svg>`;
const BOWL_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="11" rx="8" ry="2.5" fill="${PALETTE.tangerine}" stroke="${PALETTE.ink}" stroke-width="1.6"/><path d="M3 11h18l-2.5 8h-13z" fill="${PALETTE.pink}" stroke="${PALETTE.ink}" stroke-width="2" stroke-linejoin="round"/></svg>`;
const DARK_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>`;

export const tileName = (c: number) => `row ${rowOf(c) + 1}, column ${colOf(c) + 1}`;

export interface GardenView {
  start: number;
  end: number;
  /** Tile → a paw print (on the route). */
  known: ReadonlyMap<number, boolean>;
  /** The walk being drawn, flap first. */
  path: readonly number[];
  /** Once the game is over: the cat's real walk. */
  truth?: readonly number[];
}

export interface Garden {
  node: HTMLElement;
  tiles: HTMLElement[];
  set(view: GardenView): void;
  /** The tile under a viewport point, or null. */
  tileAt(x: number, y: number): number | null;
}

function line(points: readonly number[], className: string): SVGPolylineElement {
  const pl = document.createElementNS(SVG, "polyline");
  pl.setAttribute("points", points.map((c) => `${colOf(c) + 0.5},${rowOf(c) + 0.5}`).join(" "));
  pl.setAttribute("class", className);
  return pl;
}

export function createGarden(label = "The garden"): Garden {
  const node = el("div", "garden");
  node.setAttribute("aria-label", label);
  const grid = node.appendChild(el("div", "garden-grid"));
  const tiles = Array.from({ length: CELLS }, (_, c) => {
    const t = grid.appendChild(el("div", "tile"));
    t.dataset.cell = String(c);
    t.appendChild(el("span", "face"));
    return t;
  });
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`);
  svg.setAttribute("class", "garden-lines");
  svg.setAttribute("aria-hidden", "true");
  node.appendChild(svg);

  function set(v: GardenView) {
    const onPath = new Set(v.path);
    tiles.forEach((t, c) => {
      const k = v.known.get(c);
      const face = t.firstElementChild as HTMLElement;
      const kind = c === v.start ? "flap" : c === v.end ? "bowl" : k === true ? "lit" : k === false ? "dark" : "";
      t.className = `tile ${kind}${onPath.has(c) ? " on-path" : ""}${c === v.path.at(-1) ? " head" : ""}${v.truth?.includes(c) ? " truth" : ""}`;
      face.innerHTML = kind === "flap" ? FLAP_SVG : kind === "bowl" ? BOWL_SVG : kind === "lit" ? PAW_SVG : kind === "dark" ? DARK_SVG : "";
      const step = v.path.indexOf(c);
      const state = kind === "flap" ? "the cat flap" : kind === "bowl" ? "the bowl" : k === true ? "a paw print, the cat stepped here" : "grass";
      t.setAttribute("aria-label", `${tileName(c)}: ${state}${step >= 0 ? `, step ${step + 1} of your walk` : ""}`);
    });
    svg.replaceChildren();
    if (v.truth) svg.appendChild(line(v.truth, "truth-line"));
    if (v.path.length > 1) svg.appendChild(line(v.path, "path-line"));
    const head = v.path.at(-1);
    if (head !== undefined) {
      const dot = document.createElementNS(SVG, "circle");
      dot.setAttribute("cx", String(colOf(head) + 0.5));
      dot.setAttribute("cy", String(rowOf(head) + 0.5));
      dot.setAttribute("r", "0.17");
      dot.setAttribute("class", "path-head");
      svg.appendChild(dot);
    }
  }

  function tileAt(x: number, y: number): number | null {
    const r = grid.getBoundingClientRect();
    if (x < r.left || y < r.top || x >= r.right || y >= r.bottom) return null;
    const col = Math.floor(((x - r.left) / r.width) * SIZE);
    const row = Math.floor(((y - r.top) / r.height) * SIZE);
    return row * SIZE + col;
  }

  return { node, tiles, set, tileAt };
}

export interface Yard {
  node: HTMLElement;
  /** Mark the row and column clues the last walk broke (none to clear them). */
  setBroken(rows: readonly number[], cols: readonly number[]): void;
}

/** The garden with its edge clues: tiles per column along the top, tiles per row down the left. */
export function createYard(garden: Garden, rowCounts: readonly number[], colCounts: readonly number[]): Yard {
  const node = el("div", "yard");
  node.appendChild(el("span", "yard-corner"));
  const top = node.appendChild(el("div", "clues clues-cols"));
  const side = node.appendChild(el("div", "clues clues-rows"));
  node.appendChild(garden.node);
  const clue = (parent: HTMLElement, n: number, what: string) => {
    const c = parent.appendChild(el("span", "clue", String(n)));
    c.setAttribute("aria-label", `${what}: ${n} ${n === 1 ? "tile" : "tiles"}`);
    return c;
  };
  const cols = colCounts.map((n, i) => clue(top, n, `Column ${i + 1}`));
  const rows = rowCounts.map((n, i) => clue(side, n, `Row ${i + 1}`));
  top.setAttribute("role", "list");
  side.setAttribute("role", "list");
  for (const c of [...cols, ...rows]) c.setAttribute("role", "listitem");
  return {
    node,
    setBroken(br, bc) {
      rows.forEach((c, i) => c.classList.toggle("broken", br.includes(i)));
      cols.forEach((c, i) => c.classList.toggle("broken", bc.includes(i)));
    },
  };
}

/** A small picture of one try: its walk. For the log and review. */
export function tryThumb(guess: readonly number[], start: number, end: number): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`);
  svg.setAttribute("class", "thumb");
  svg.setAttribute("aria-hidden", "true");
  for (let c = 0; c < CELLS; c++) {
    const rect = document.createElementNS(SVG, "rect");
    rect.setAttribute("x", String(colOf(c) + 0.06));
    rect.setAttribute("y", String(rowOf(c) + 0.06));
    rect.setAttribute("width", "0.88");
    rect.setAttribute("height", "0.88");
    rect.setAttribute("rx", "0.15");
    const inGuess = guess.includes(c);
    const kind = c === start || c === end ? "end" : !inGuess ? "off" : "lit";
    rect.setAttribute("class", `t-${kind}`);
    svg.appendChild(rect);
  }
  svg.appendChild(line(guess, "thumb-line"));
  return svg;
}

/** One try in the log: its walk and how many edge clues it broke. */
export function tryRow(n: number, guess: readonly number[], broken: number, start: number, end: number): HTMLElement {
  const li = el("li", "try");
  li.appendChild(tryThumb(guess, start, end));
  const text = li.appendChild(el("span", "try-text"));
  text.appendChild(el("b", "", `Try ${n}`));
  text.appendChild(el("span", "", broken === 0 ? "The cat's walk!" : `Broke ${broken} ${broken === 1 ? "clue" : "clues"}`));
  return li;
}
