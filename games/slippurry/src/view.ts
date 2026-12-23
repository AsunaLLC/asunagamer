/** Drawing the room. Used by the game and by the how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";
import { CELLS, colOf, type Dir, rowOf, SIZE } from "./logic";

const SVG = "http://www.w3.org/2000/svg";

export const CAT_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 27c0-8 3-13 10-13s10 5 10 13z" fill="${PALETTE.tangerine}" stroke="${PALETTE.ink}" stroke-width="2.2" stroke-linejoin="round"/><path d="M7 15 6 4l7 6h6l7-6-1 11c0 5-4 8-9 8s-9-3-9-8z" fill="${PALETTE.tangerine}" stroke="${PALETTE.ink}" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12.5" cy="14.5" r="1.6" fill="${PALETTE.ink}"/><circle cx="19.5" cy="14.5" r="1.6" fill="${PALETTE.ink}"/><path d="M14.5 18.5 16 20l1.5-1.5" fill="none" stroke="${PALETTE.ink}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const BOWL_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="11" rx="8" ry="2.5" fill="${PALETTE.tangerine}" stroke="${PALETTE.ink}" stroke-width="1.6"/><path d="M3 11h18l-2.5 8h-13z" fill="${PALETTE.pink}" stroke="${PALETTE.ink}" stroke-width="2" stroke-linejoin="round"/></svg>`;
export const CUSHION_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5c3 1.5 13 1.5 16 0 1.5 3 1.5 11 0 14-3-1.5-13-1.5-16 0-1.5-3-1.5-11 0-14z" fill="${PALETTE.purple}" stroke="${PALETTE.ink}" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="1.6" fill="${PALETTE.ink}"/></svg>`;
const FURNITURE_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" fill="${PALETTE.lilac}" stroke="${PALETTE.ink}" stroke-width="2"/><path d="M3 10h18M9 10v10M15 10v10" stroke="${PALETTE.ink}" stroke-width="1.6"/></svg>`;
export const ARROW_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M5 11l7-7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export const tileName = (c: number) => `row ${rowOf(c) + 1}, column ${colOf(c) + 1}`;

export interface RoomView {
  cat: number;
  bowls: readonly number[];
  eaten: ReadonlySet<number>;
  furniture: ReadonlySet<number>;
  /** Cushions on the floor. Draggable when `movable`. */
  cushions: readonly number[];
  movable: boolean;
  /** Where the cat is now, and the stops of this run so far (trail). */
  pos: number;
  stops: readonly number[];
  /** Free tiles take drops while cushions can move. */
  targets: boolean;
}

export interface Room {
  node: HTMLElement;
  grid: HTMLElement;
  /** The floor tiles, by cell. */
  tiles: HTMLElement[];
  set(view: RoomView): void;
}

function point(c: number) {
  return `${colOf(c) + 0.5},${rowOf(c) + 0.5}`;
}

export function createRoom(label = "The room"): Room {
  const node = el("div", "room");
  node.setAttribute("aria-label", label);
  node.setAttribute("role", "group");
  // A grid of rows of tiles for screen readers; the rows are `display: contents`, so the tiles lay out as one 7x7 grid.
  const grid = node.appendChild(el("div", "room-grid"));
  grid.setAttribute("role", "grid");
  grid.setAttribute("aria-label", "Floor");
  const rows = Array.from({ length: SIZE }, () => {
    const row = grid.appendChild(el("div", "room-row"));
    row.setAttribute("role", "row");
    return row;
  });
  const tiles = Array.from({ length: CELLS }, (_, c) => {
    const t = rows[rowOf(c)]!.appendChild(el("div", "tile"));
    t.dataset.cell = String(c);
    t.setAttribute("role", "gridcell");
    return t;
  });
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`);
  svg.setAttribute("class", "trail");
  svg.setAttribute("aria-hidden", "true");
  node.appendChild(svg);
  const cat = node.appendChild(el("div", "cat"));
  cat.innerHTML = CAT_SVG;
  cat.setAttribute("aria-hidden", "true");
  let lastPos = -1;

  function set(v: RoomView) {
    const cushionAt = new Map(v.cushions.map((c, i) => [c, i]));
    tiles.forEach((t, c) => {
      const bowl = v.bowls.includes(c);
      const eaten = v.eaten.has(c);
      const furniture = v.furniture.has(c);
      const cushion = cushionAt.get(c);
      t.className = `tile${furniture ? " furniture" : ""}${bowl ? (eaten ? " bowl eaten" : " bowl") : ""}`;
      t.replaceChildren();
      if (furniture) t.innerHTML = FURNITURE_SVG;
      else if (bowl && !eaten) t.innerHTML = BOWL_SVG;
      if (cushion !== undefined) t.appendChild(cushionNode(cushion, v.movable, c));
      const free = !furniture && !bowl && c !== v.cat;
      // A free tile takes a cushion while cushions can move: keyboard players reach it after picking a cushion up.
      if (v.targets && free && cushion === undefined) {
        t.dataset.placeTarget = `t${c}`;
        t.tabIndex = -1;
      } else {
        delete t.dataset.placeTarget;
        t.removeAttribute("tabindex");
      }
      const what = furniture ? "furniture" : bowl ? (eaten ? "an empty bowl" : "a food bowl") : cushion !== undefined ? "a cushion" : "floor";
      t.setAttribute("aria-label", `${tileName(c)}: ${what}${c === v.pos ? ", the cat is here" : ""}`);
    });
    svg.replaceChildren();
    if (v.stops.length > 1) {
      const line = document.createElementNS(SVG, "polyline");
      line.setAttribute("points", v.stops.map(point).join(" "));
      line.setAttribute("class", "trail-line");
      svg.appendChild(line);
    }
    // The cat slides: longer dashes take a little longer.
    const dist = lastPos < 0 ? 0 : Math.abs(rowOf(v.pos) - rowOf(lastPos)) + Math.abs(colOf(v.pos) - colOf(lastPos));
    cat.style.transitionDuration = `${Math.min(420, 70 * dist)}ms`;
    cat.style.left = `${(colOf(v.pos) / SIZE) * 100}%`;
    cat.style.top = `${(rowOf(v.pos) / SIZE) * 100}%`;
    lastPos = v.pos;
  }

  return { node, grid, tiles, set };
}

export function cushionNode(i: number, movable: boolean, at: number | null): HTMLElement {
  const b = el(movable ? "button" : "span", "cushion");
  b.innerHTML = CUSHION_SVG;
  if (movable) {
    (b as HTMLButtonElement).type = "button";
    b.dataset.placeItem = `c${i}`;
    b.setAttribute("aria-label", at === null ? `Cushion ${i + 1}, in your basket` : `Cushion ${i + 1}, on ${tileName(at)}`);
  }
  return b;
}

/** The four dash buttons, as a little d-pad. */
export function dpad(onDash: (d: Dir) => void): { node: HTMLElement; buttons: Record<Dir, HTMLButtonElement> } {
  const node = el("div", "dpad");
  const make = (d: Dir) => {
    const b = node.appendChild(el("button", `kit-btn dash dash-${d}`));
    b.type = "button";
    b.innerHTML = ARROW_SVG;
    b.setAttribute("aria-label", `Dash ${d}`);
    b.addEventListener("click", () => onDash(d));
    return b;
  };
  return { node, buttons: { up: make("up"), left: make("left"), right: make("right"), down: make("down") } };
}
