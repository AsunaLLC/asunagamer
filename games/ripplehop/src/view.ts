/** Drawing the pond. Used by the game, its review and the how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";
import { type Board, type Cat, cellOf, FAR, isUp, type Move, NEAR, xOf, yOf } from "./logic";

const SVG = "http://www.w3.org/2000/svg";
/** SVG units per cell, and the height of each bank. */
const U = 10;
const BANK = 8;
/** Lily-pad green: the theme's Great-tier green. */
const PAD = "#5ac9a6";
const WATER = PALETTE.lilac;

export interface PondView {
  /** Where the cat is, or null to draw no cat. */
  cat: Cat | null;
  /** The beat the pads are drawn on. */
  beat: number;
  /** Cells the cat may hop to (or FAR), ringed as targets. */
  targets?: readonly number[];
  /** A route to draw, from the near bank. */
  trail?: readonly Move[];
  /** A second, dashed route (Mewtex's par route in the review). */
  ghost?: readonly Move[];
  /** Draw every pad as up (the review), with its cycle only. */
  still?: boolean;
}

export interface Pond {
  node: HTMLElement;
  svg: SVGSVGElement;
  set(view: PondView): void;
}

function node<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>, parent?: Element): SVGElementTagNameMap[K] {
  const n = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  parent?.appendChild(n);
  return n;
}

/** Centre of a position in SVG units. */
export function centre(board: Board, pos: number): [number, number] {
  if (pos === NEAR) return [board.start * U + U / 2, BANK + board.h * U + BANK / 2];
  if (pos === FAR) return [-1, BANK / 2];
  return [xOf(board, pos) * U + U / 2, BANK + yOf(board, pos) * U + U / 2];
}

/** The positions a route visits, one per beat (start on the near bank). */
export function positions(board: Board, route: readonly Move[]): number[] {
  const out = [NEAR];
  let pos = NEAR;
  for (const m of route) {
    if (m === "W") {
      out.push(pos);
      continue;
    }
    if (pos === NEAR) pos = cellOf(board, board.start, board.h - 1);
    else if (m === "U") pos = yOf(board, pos) === 0 ? FAR : pos - board.w;
    else if (m === "D") pos += board.w;
    else if (m === "L") pos -= 1;
    else pos += 1;
    out.push(pos);
  }
  return out;
}

export const cellName = (board: Board, c: number) => `row ${yOf(board, c) + 1}, column ${xOf(board, c) + 1}`;

const CAT_PATH =
  "M-3.2 1.6 C-3.4 -1.2 -2.6 -2.2 -2.4 -2.2 L-2.6 -4.4 L-0.9 -2.9 C-0.3 -3.1 0.3 -3.1 0.9 -2.9 L2.6 -4.4 L2.4 -2.2 C2.6 -2.2 3.4 -1.2 3.2 1.6 C3 3.2 -3 3.2 -3.2 1.6 Z";

function drawCat(parent: Element, x: number, y: number, sinking: boolean) {
  const g = node("g", { transform: `translate(${x} ${y})`, class: `cat${sinking ? " sinking" : ""}` }, parent);
  node("path", { d: CAT_PATH, fill: PALETTE.paper, stroke: PALETTE.ink, "stroke-width": 0.7, "stroke-linejoin": "round" }, g);
  node("path", { d: "M-2.1 -3.2 L-1.3 -2.6 M2.1 -3.2 L1.3 -2.6", stroke: PALETTE.pink, "stroke-width": 0.6, "stroke-linecap": "round" }, g);
  node("circle", { cx: -1.1, cy: -0.4, r: 0.42, fill: PALETTE.ink }, g);
  node("circle", { cx: 1.1, cy: -0.4, r: 0.42, fill: PALETTE.ink }, g);
  node("path", { d: "M-0.4 0.6 L0 1 L0.4 0.6", fill: "none", stroke: PALETTE.ink, "stroke-width": 0.4, "stroke-linecap": "round" }, g);
}

function drawFish(parent: Element, x: number, y: number) {
  const g = node("g", { transform: `translate(${x} ${y})`, class: "fish" }, parent);
  node("path", { d: "M-1.8 0 C-1 -1.2 0.8 -1.2 1.4 0 C0.8 1.2 -1 1.2 -1.8 0 Z M1.2 0 L2.4 -0.9 L2.4 0.9 Z", fill: PALETTE.tangerine, stroke: PALETTE.ink, "stroke-width": 0.4, "stroke-linejoin": "round" }, g);
  node("circle", { cx: -0.9, cy: -0.15, r: 0.25, fill: PALETTE.ink }, g);
}

function routeLine(board: Board, route: readonly Move[], className: string, parent: Element) {
  const pos = positions(board, route);
  const pts = pos.map((p, i) => {
    if (p === FAR) {
      const [px] = centre(board, pos[i - 1]!);
      return [px, BANK / 2];
    }
    return centre(board, p);
  });
  node("polyline", { points: pts.map(([x, y]) => `${x},${y}`).join(" "), class: className }, parent);
  // Waits: a badge with how many beats the cat stayed.
  const waits = new Map<number, number>();
  route.forEach((m, i) => {
    if (m === "W") waits.set(pos[i]!, (waits.get(pos[i]!) ?? 0) + 1);
  });
  for (const [p, n] of waits) {
    const [x, y] = centre(board, p);
    const g = node("g", { class: `wait-badge ${className}-wait`, transform: `translate(${x + 3} ${y - 3.2})` }, parent);
    node("circle", { r: 1.9 }, g);
    node("text", { y: 0.75, "text-anchor": "middle" }, g).textContent = `${n}`;
  }
}

export function createPond(board: Board, label: string): Pond {
  const wrap = el("div", "pond");
  const width = board.w * U;
  const height = board.h * U + BANK * 2;
  const svg = node("svg", { viewBox: `0 0 ${width} ${height}`, role: "group", "aria-label": label }) as SVGSVGElement;
  wrap.appendChild(svg);
  wrap.style.aspectRatio = `${width} / ${height}`;

  function set(v: PondView) {
    svg.replaceChildren();
    // Banks and water.
    node("rect", { x: 0, y: 0, width, height: BANK, class: "bank far" }, svg);
    node("rect", { x: 0, y: BANK + board.h * U, width, height: BANK, class: "bank near" }, svg);
    node("rect", { x: 0, y: BANK, width, height: board.h * U, fill: WATER }, svg);
    node("text", { x: width / 2, y: BANK / 2 + 1.1, class: "bank-label", "text-anchor": "middle" }, svg).textContent = "Far bank";
    const nearLabelX = board.start < board.w / 2 ? width - 1.5 : 1.5;
    node("text", { x: nearLabelX, y: BANK + board.h * U + BANK / 2 + 1.1, class: "bank-label", "text-anchor": board.start < board.w / 2 ? "end" : "start" }, svg).textContent = "Near bank";

    const targets = new Set(v.targets ?? []);
    for (let c = 0; c < board.w * board.h; c++) {
      const [x, y] = centre(board, c);
      const pad = board.pads.get(c);
      if (!pad) continue;
      const up = v.still || isUp(pad, v.beat);
      const rock = pad.period === 1;
      const g = node("g", { class: `pad${up ? "" : " sunk"}${rock ? " rock" : ""}` }, svg);
      if (rock) {
        node("path", { d: `M${x - 3.6} ${y + 1.2} C${x - 3.8} ${y - 2.4} ${x - 1} ${y - 3.6} ${x + 1} ${y - 3.2} C${x + 3.4} ${y - 2.8} ${x + 4} ${y} ${x + 3.4} ${y + 1.6} C${x + 2.4} ${y + 3} ${x - 3} ${y + 3} ${x - 3.6} ${y + 1.2} Z`, class: "rock-body" }, g);
      } else {
        const cy = y - 0.9;
        const r = 3.5;
        // A lily pad: a disc with a notch cut to the centre.
        node("path", { d: `M${x} ${cy} L${x + r * 0.5} ${cy - r * 0.87} A${r} ${r} 0 1 0 ${x + r * 0.87} ${cy - r * 0.5} Z`, class: "pad-body" }, g);
        // Its beat cycle: one pip per beat, filled when the pad is up.
        const n = pad.period;
        const gap = 1.55;
        const x0 = x - ((n - 1) * gap) / 2;
        for (let i = 0; i < n; i++) {
          const on = pad.up.includes(i);
          const now = !v.still && i === v.beat % n;
          node("circle", { cx: x0 + i * gap, cy: y + 3.85, r: now ? 0.72 : 0.5, class: `pip${on ? " on" : ""}${now ? " now" : ""}` }, g);
        }
      }
      if (targets.has(c)) node("circle", { cx: x, cy: y - (rock ? 0 : 0.9), r: 4.3, class: "target" }, svg);
    }
    // Fish not yet picked up.
    for (const [c, bit] of board.fish) {
      if (!v.still && v.cat && v.cat.got & bit) continue;
      const [x, y] = centre(board, c);
      drawFish(svg, x + 1.6, y - 2.6);
    }
    if (targets.has(FAR) && v.cat && v.cat.pos >= 0) {
      const [x] = centre(board, v.cat.pos);
      node("circle", { cx: x, cy: BANK / 2, r: 3.3, class: "target" }, svg);
    }
    if (v.ghost) routeLine(board, v.ghost, "ghost-line", svg);
    if (v.trail && v.trail.length) routeLine(board, v.trail, "trail-line", svg);
    if (v.cat) {
      let [x, y] = centre(board, v.cat.pos);
      if (v.cat.pos === FAR) {
        const last = v.trail ? positions(board, v.trail).at(-2) : undefined;
        x = last !== undefined && last >= 0 ? centre(board, last)[0] : width / 2;
        y = BANK / 2;
      }
      const pad = v.cat.pos >= 0 ? board.pads.get(v.cat.pos) : undefined;
      drawCat(svg, x, y + (v.cat.pos >= 0 ? -0.6 : 0), !!pad && !v.still && !isUp(pad, v.beat));
    }
  }

  return { node: wrap, svg, set };
}

/** The position under a client point: a cell, FAR for the far bank, NEAR for the near bank, or null. */
export function positionAt(board: Board, svg: SVGSVGElement, clientX: number, clientY: number): number | null {
  const r = svg.getBoundingClientRect();
  const x = ((clientX - r.left) / r.width) * board.w * U;
  const y = ((clientY - r.top) / r.height) * (board.h * U + BANK * 2);
  if (x < 0 || x >= board.w * U || y < 0) return null;
  if (y < BANK) return FAR;
  const row = Math.floor((y - BANK) / U);
  if (row >= board.h) return y <= board.h * U + BANK * 2 ? NEAR : null;
  return cellOf(board, Math.floor(x / U), row);
}
