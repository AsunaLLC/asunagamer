/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";
import type { Color, Shape, Tile } from "./logic";

const COLOR_HEX: Record<Color, string> = { purple: PALETTE.purple, tangerine: PALETTE.tangerine, pink: PALETTE.pink };

/** Shape outlines centred on (0, 0), about 20 units across. */
const SHAPE_PATH: Record<Shape, string> = {
  circle: `<circle r="9.5"/>`,
  triangle: `<path d="M0 -10.5 L10.5 8.5 H-10.5 Z"/>`,
  square: `<rect x="-9" y="-9" width="18" height="18" rx="1.5"/>`,
};

/** Where shapes sit in a 60×60 tile, by count. */
const LAYOUT: Record<number, [number, number][]> = {
  1: [[30, 30]],
  2: [
    [18, 30],
    [42, 30],
  ],
  3: [
    [30, 17],
    [17, 42],
    [43, 42],
  ],
};

export function tileName(t: Tile): string {
  return `${t.count} ${t.fill} ${t.color} ${t.shape}${t.count === 1 ? "" : "s"}`;
}

/** SVG markup for a tile. Built only from the constants above and validated tile fields. */
export function tileSvg(t: Tile): string {
  const hex = COLOR_HEX[t.color];
  const paint =
    t.fill === "solid"
      ? `fill="${hex}" stroke="${PALETTE.ink}" stroke-width="2.2"`
      : `fill="${PALETTE.paper}" stroke="${hex}" stroke-width="3.6"`;
  const shapes = (LAYOUT[t.count] ?? [])
    .map(([x, y]) => `<g transform="translate(${x} ${y})" ${paint} stroke-linejoin="round">${SHAPE_PATH[t.shape]}</g>`)
    .join("");
  return `<svg viewBox="0 0 60 60" aria-hidden="true" focusable="false">${shapes}</svg>`;
}

export function tileNode(t: Tile, className = "tile"): HTMLElement {
  const node = el("span", className);
  node.innerHTML = tileSvg(t);
  node.setAttribute("role", "img");
  node.setAttribute("aria-label", tileName(t));
  return node;
}

/** Check and cross marks, drawn as SVG so they look the same on every device. */
/**
 * Follows and Breaks are sides, not verdicts: a target (inside the rule) and a
 * no-sign (against it). Check and X are kept for right and wrong (the shared
 * verdict kit), so the two never mean the same thing.
 */
export const SIDE_SVG = {
  follows: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="2.8"/><circle cx="12" cy="12" r="3.8" fill="currentColor"/></svg>`,
  breaks: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="2.8"/><path d="M6 18L18 6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>`,
} as const;

/** An inline icon sized to the surrounding text. `svg` must be one of our own constants. */
export function icon(svg: string): HTMLElement {
  const node = el("span", "icon");
  node.innerHTML = svg;
  return node;
}

/** An element holding an icon followed by a label. */
export function iconLabel<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, svg: string, text: string) {
  const node = el(tag, className);
  node.append(icon(svg), text);
  return node;
}

/** A labelled box of example tiles: "Follows" or "Breaks". Your tests are dashed; the newest one pops in. */
export function evidenceBox(kind: "follows" | "breaks", examples: Tile[], tested: Tile[], fresh: Tile | null = null): HTMLElement {
  const box = el("section", `evidence ${kind}`);
  box.appendChild(
    kind === "follows"
      ? iconLabel("h2", "evidence-title", SIDE_SVG.follows, "Follows the rule")
      : iconLabel("h2", "evidence-title", SIDE_SVG.breaks, "Breaks the rule"),
  );
  const tiles = box.appendChild(el("div", "evidence-tiles"));
  for (const t of examples) tiles.appendChild(tileNode(t));
  for (const t of tested) {
    const node = tiles.appendChild(tileNode(t, t === fresh ? "tile tested kit-pop" : "tile tested"));
    node.setAttribute("aria-label", `${tileName(t)}, your test`);
  }
  return box;
}
