/** Drawing the numbered floor. Used by the game, its review and the how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";

const SVG = "http://www.w3.org/2000/svg";

/** The cat: an orange head with ears, sat in the corner of its tile so the number stays readable. */
export const CAT_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9 3.5 2.5 9 6h6l5.5-3.5L20 9c1.3 1.5 2 3.3 2 5.2C22 19 17.5 22 12 22S2 19 2 14.2C2 12.3 2.7 10.5 4 9z" fill="${PALETTE.tangerine}" stroke="${PALETTE.ink}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="8.5" cy="13.5" r="1.4" fill="${PALETTE.ink}"/><circle cx="15.5" cy="13.5" r="1.4" fill="${PALETTE.ink}"/><path d="M10.6 16.6 12 17.6l1.4-1" fill="none" stroke="${PALETTE.ink}" stroke-width="1.4" stroke-linecap="round"/></svg>`;
export const FISH_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12c3-4.5 7.5-6 11-5 2.4.7 4 2.6 4.8 5-.8 2.4-2.4 4.3-4.8 5-3.5 1-8-.5-11-5z" fill="${PALETTE.pink}" stroke="${PALETTE.ink}" stroke-width="1.8" stroke-linejoin="round"/><path d="M18.3 12 22 8v8z" fill="${PALETTE.pink}" stroke="${PALETTE.ink}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="7" cy="11" r="1.2" fill="${PALETTE.ink}"/></svg>`;

/** Most jumps the route line draws, the latest ones: a long hunt would cover the floor in lines. */
export const MAX_TRAIL = 20;

export interface FloorView {
  numbers: readonly number[];
  fish: number;
  /** The cat's route so far, start first; the cat sits on the last tile. */
  route: readonly number[];
  /** Tiles the cat can jump to now: tappable. */
  targets: readonly number[];
  /** A second route drawn in purple (the review's shortest route). */
  best?: readonly number[];
  /** Draw the end of the cat's route as a line. Default true. */
  trail?: boolean;
}

export interface Floor {
  node: HTMLElement;
  tiles: HTMLButtonElement[];
  set(view: FloorView): void;
}

const rowOf = (c: number, size: number) => Math.floor(c / size);
const colOf = (c: number, size: number) => c % size;
export const tileName = (c: number, size: number) => `row ${rowOf(c, size) + 1}, column ${colOf(c, size) + 1}`;

function line(points: readonly number[], size: number, className: string): SVGPolylineElement {
  const pl = document.createElementNS(SVG, "polyline");
  pl.setAttribute("points", points.map((c) => `${colOf(c, size) + 0.5},${rowOf(c, size) + 0.5}`).join(" "));
  pl.setAttribute("class", className);
  return pl;
}

/** A size x size floor of numbered tiles; `onPick` hears taps on tappable tiles. */
export function createFloor(size: number, label: string, onPick?: (cell: number) => void): Floor {
  const node = el("div", "floor");
  node.style.setProperty("--n", String(size));
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", label);
  const grid = node.appendChild(el("div", "floor-grid"));
  const tiles = Array.from({ length: size * size }, (_, c) => {
    const t = grid.appendChild(el("button", "tile"));
    t.type = "button";
    t.dataset.cell = String(c);
    t.disabled = true;
    t.append(el("span", "face"));
    if (onPick) t.addEventListener("click", () => onPick(c));
    return t;
  });
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("class", "floor-lines");
  svg.setAttribute("aria-hidden", "true");
  node.appendChild(svg);

  let lastAt = -1;
  function set(v: FloorView) {
    const at = v.route.at(-1)!;
    const targets = new Set(v.targets);
    const visited = new Set(v.route);
    const best = new Set(v.best ?? []);
    tiles.forEach((t, c) => {
      const face = t.firstElementChild as HTMLElement;
      const n = v.numbers[c] ?? 0;
      const isCat = c === at;
      const isFish = c === v.fish;
      t.className = `tile${isCat ? " cat" : ""}${isFish ? " fish" : ""}${targets.has(c) ? " target" : ""}${visited.has(c) && !isCat ? " visited" : ""}${best.has(c) ? " on-best" : ""}`;
      t.disabled = !targets.has(c);
      face.replaceChildren();
      if (isFish) {
        face.insertAdjacentHTML("beforeend", FISH_SVG);
        if (isCat) face.insertAdjacentHTML("beforeend", `<span class="cat-mark">${CAT_SVG}</span>`);
      } else {
        face.append(el("span", "num", String(n)));
        if (isCat) face.insertAdjacentHTML("beforeend", `<span class="cat-mark">${CAT_SVG}</span>`);
      }
      const what = isFish ? (isCat ? "the fish, with the cat on it" : "the fish") : `${n}${isCat ? ", the cat is here" : ""}`;
      const been = v.trail !== false && visited.has(c) && !isCat ? ", visited" : "";
      const step = v.best?.indexOf(c) ?? -1;
      const onBest = step > 0 ? `, jump ${step} of the shortest route` : "";
      t.setAttribute("aria-label", `${tileName(c, size)}: ${what}${been}${onBest}${targets.has(c) ? ". Jump here" : ""}`);
    });
    if (at !== lastAt) {
      tiles[at]?.classList.add("landed");
      lastAt = at;
    }
    svg.replaceChildren();
    if (v.best && v.best.length > 1) svg.appendChild(line(v.best, size, "best-line"));
    if (v.trail !== false && v.route.length > 1) svg.appendChild(line(v.route.slice(-MAX_TRAIL - 1), size, "route-line"));
  }

  return { node, tiles, set };
}
