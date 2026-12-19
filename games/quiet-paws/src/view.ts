/** Drawing the floor. Used by the game and by the how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";
import { type Board, colOf, rowOf } from "./logic";

const SVG = "http://www.w3.org/2000/svg";

const CAT_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20c0-5 2-8 2-8L5.5 4l5 4h3l5-4L17 12s2 3 2 8z" fill="${PALETTE.tangerine}" stroke="${PALETTE.ink}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="9.5" cy="14" r="1.2" fill="${PALETTE.ink}"/><circle cx="14.5" cy="14" r="1.2" fill="${PALETTE.ink}"/><path d="M11 17h2l-1 1z" fill="${PALETTE.pink}" stroke="${PALETTE.ink}" stroke-width="0.8"/></svg>`;
const FRIDGE_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="2.5" width="14" height="19" rx="2.5" fill="${PALETTE.paper}" stroke="${PALETTE.ink}" stroke-width="1.8"/><path d="M5 9.5h14" stroke="${PALETTE.ink}" stroke-width="1.6"/><path d="M8 5v2.5M8 12v4" stroke="${PALETTE.ink}" stroke-width="1.8" stroke-linecap="round"/></svg>`;

export const tileName = (c: number, cols: number) => `row ${rowOf(c, cols) + 1}, column ${colOf(c, cols) + 1}`;

export interface FloorView {
  /** The route being drawn (or shown), cat first. */
  path: readonly number[];
  /** Once the game is over: Mewtex's quietest route. */
  truth?: readonly number[];
}

export interface Floor {
  node: HTMLElement;
  set(view: FloorView): void;
  /** The board under a viewport point, or null. */
  tileAt(x: number, y: number): number | null;
}

function line(points: readonly number[], cols: number, className: string): SVGPolylineElement {
  const pl = document.createElementNS(SVG, "polyline");
  pl.setAttribute("points", points.map((c) => `${colOf(c, cols) + 0.5},${rowOf(c, cols) + 0.5}`).join(" "));
  pl.setAttribute("class", className);
  return pl;
}

/** Louder boards are darker wood, so the numbers read at a glance as well as by value. */
const shade = (creak: number) => (creak <= 3 ? "soft" : creak <= 6 ? "mid" : "loud");

export function createFloor(board: Board, label = "The floor"): Floor {
  const { rows, cols } = board;
  const node = el("div", "floor");
  node.style.setProperty("--rows", String(rows));
  node.style.setProperty("--cols", String(cols));
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", label);
  const grid = node.appendChild(el("div", "floor-grid"));
  const tiles = board.creak.map((v, c) => {
    const kind = c === board.start ? "cat" : c === board.end ? "fridge" : shade(v);
    const t = grid.appendChild(el("div", `tile ${kind}`));
    t.dataset.cell = String(c);
    const face = t.appendChild(el("span", "face"));
    if (kind === "cat") face.innerHTML = CAT_SVG;
    else if (kind === "fridge") face.innerHTML = FRIDGE_SVG;
    else face.appendChild(el("b", "num", String(v)));
    return t;
  });
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${cols} ${rows}`);
  svg.setAttribute("class", "floor-lines");
  svg.setAttribute("aria-hidden", "true");
  node.appendChild(svg);

  function set(v: FloorView) {
    const onPath = new Set(v.path);
    const onTruth = new Set(v.truth ?? []);
    tiles.forEach((t, c) => {
      t.classList.toggle("on-path", onPath.has(c));
      t.classList.toggle("head", c === v.path.at(-1));
      t.classList.toggle("truth", onTruth.has(c));
      const what = c === board.start ? "the cat" : c === board.end ? "the fridge" : `creaks ${board.creak[c]}`;
      const step = v.path.indexOf(c);
      t.setAttribute("aria-label", `${tileName(c, cols)}: ${what}${step > 0 ? `, step ${step} of your route` : ""}`);
    });
    svg.replaceChildren();
    if (v.truth) svg.appendChild(line(v.truth, cols, "truth-line"));
    if (v.path.length > 1) svg.appendChild(line(v.path, cols, "path-line"));
    const head = v.path.at(-1);
    if (head !== undefined && !v.truth) {
      const dot = document.createElementNS(SVG, "circle");
      dot.setAttribute("cx", String(colOf(head, cols) + 0.5));
      dot.setAttribute("cy", String(rowOf(head, cols) + 0.5));
      dot.setAttribute("r", "0.16");
      dot.setAttribute("class", "path-head");
      svg.appendChild(dot);
    }
  }

  function tileAt(x: number, y: number): number | null {
    const r = grid.getBoundingClientRect();
    if (x < r.left || y < r.top || x >= r.right || y >= r.bottom) return null;
    const col = Math.floor(((x - r.left) / r.width) * cols);
    const row = Math.floor(((y - r.top) / r.height) * rows);
    return row * cols + col;
  }

  return { node, set, tileAt };
}

/** A small picture of one route on the floor, for the tries list and the review. */
export function routeThumb(route: readonly number[], board: Board, className = "thumb-line"): SVGSVGElement {
  const { rows, cols } = board;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${cols} ${rows}`);
  svg.setAttribute("class", "thumb");
  svg.style.aspectRatio = `${cols} / ${rows}`;
  svg.setAttribute("aria-hidden", "true");
  board.creak.forEach((v, c) => {
    const rect = document.createElementNS(SVG, "rect");
    rect.setAttribute("x", String(colOf(c, cols) + 0.06));
    rect.setAttribute("y", String(rowOf(c, cols) + 0.06));
    rect.setAttribute("width", "0.88");
    rect.setAttribute("height", "0.88");
    rect.setAttribute("rx", "0.15");
    rect.setAttribute("class", `t-${c === board.start || c === board.end ? "end" : shade(v)}`);
    svg.appendChild(rect);
  });
  svg.appendChild(line(route, cols, className));
  return svg;
}
