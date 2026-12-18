/** Drawing the rug, the shadows and the lamps. Used by the game and by the how-to-play demo. */
import { el, type Verdict, verdictMark } from "@purrhaps/game-kit";
import { PAW_SVG } from "@purrhaps/theme";
import { colOf, LINES, MAX_HEIGHT, rowOf, SIZE, views } from "./logic";

export const LAMP_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10l3 8H4z" fill="currentColor" stroke="#2a1b3d" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 11v4M9 21h6M12 15v6" stroke="#2a1b3d" stroke-width="2" stroke-linecap="round"/></svg>`;

export const lineName = (line: number) => (line < SIZE ? `row ${line + 1}` : `column ${line - SIZE + 1}`);

/** The kit's mark, with Purrojection's purple paw for right and the kit's red X for wrong. */
export function mark(verdict: Verdict, label?: string): HTMLElement {
  const m = verdictMark(verdict, label);
  if (verdict === "right") m.innerHTML = PAW_SVG; // static constant from the theme
  return m;
}

export interface FortView {
  front: readonly number[];
  side: readonly number[];
  footprint: readonly boolean[];
  total: number;
  /** The heights shown on the rug (0 on a footprint square = not set yet). */
  heights: readonly number[];
  /** Squares whose height a lamp showed (locked). */
  seen: ReadonlySet<number>;
  lit: ReadonlySet<number>;
  selected: number | null;
  /** A lamp waiting for its confirming tap. */
  armed: number | null;
  /** Show whether the rug's shadows match (while playing). */
  compare: boolean;
}

export interface Fort {
  node: HTMLElement;
  cells: HTMLButtonElement[];
  lamps: HTMLButtonElement[];
  set(v: FortView): void;
}

function stack(h: number): HTMLElement {
  const s = el("span", "stack");
  for (let i = 0; i < h; i++) s.appendChild(el("span", "box"));
  return s;
}

export function createFort(interactive: boolean): Fort {
  const node = el("div", "fort");
  node.appendChild(el("span", "corner"));
  const lamps: HTMLButtonElement[] = [];
  const makeLamp = (line: number) => {
    const b = el("button", `lamp ${line < SIZE ? "row-lamp" : "col-lamp"}`);
    b.type = "button";
    b.innerHTML = LAMP_SVG;
    b.dataset.line = String(line);
    if (!interactive) b.tabIndex = -1;
    lamps[line] = b;
    return b;
  };
  for (let c = 0; c < SIZE; c++) node.appendChild(makeLamp(SIZE + c));
  node.appendChild(el("span", "corner"));
  const cells: HTMLButtonElement[] = [];
  const sideBars: HTMLElement[] = [];
  for (let r = 0; r < SIZE; r++) {
    node.appendChild(makeLamp(r));
    for (let c = 0; c < SIZE; c++) {
      const b = el("button", "square");
      b.type = "button";
      b.dataset.cell = String(r * SIZE + c);
      if (!interactive) b.tabIndex = -1;
      cells.push(b);
      node.appendChild(b);
    }
    sideBars.push(node.appendChild(el("span", "shadow side")));
  }
  node.appendChild(el("span", "corner"));
  const frontBars = Array.from({ length: SIZE }, () => node.appendChild(el("span", "shadow front")));
  node.appendChild(el("span", "corner"));

  /** `unset`: the line still has stacks to set, so a shadow that is too short isn't wrong yet. */
  function bar(target: HTMLElement, want: number, have: number | null, unset: boolean, label: string) {
    target.replaceChildren();
    for (let i = 0; i < MAX_HEIGHT; i++) target.appendChild(el("span", `shade${i < want ? " on" : ""}`));
    const verdict: Verdict | null = have === null ? null : have === want ? "right" : have > want || !unset ? "wrong" : null;
    target.classList.toggle("ok", verdict === "right");
    target.classList.toggle("off", verdict === "wrong");
    if (verdict) target.appendChild(mark(verdict));
    target.setAttribute("role", "img");
    target.setAttribute("aria-label", `${label}: tallest stack ${want}${have === null ? "" : have === want ? ", your fort matches" : `, yours is ${have}`}`);
  }

  function set(v: FortView) {
    const mine = views(v.heights);
    const unset = (cells: number[]) => cells.some((i) => v.footprint[i] && !v.heights[i]);
    const col = (c: number) => Array.from({ length: SIZE }, (_, r) => r * SIZE + c);
    const row = (r: number) => Array.from({ length: SIZE }, (_, c) => r * SIZE + c);
    v.front.forEach((h, c) => bar(frontBars[c]!, h, v.compare ? mine.front[c]! : null, unset(col(c)), `Front shadow, column ${c + 1}`));
    v.side.forEach((h, r) => bar(sideBars[r]!, h, v.compare ? mine.side[r]! : null, unset(row(r)), `Side shadow, row ${r + 1}`));
    cells.forEach((b, i) => {
      const h = v.heights[i]!;
      const onRug = v.footprint[i]!;
      b.className = `square${onRug ? " boxes" : " rug"}${v.seen.has(i) ? " seen" : ""}${v.selected === i ? " selected" : ""}`;
      b.disabled = !onRug;
      b.replaceChildren();
      if (onRug) {
        b.appendChild(stack(h));
        b.appendChild(el("span", "count", h ? String(h) : "?"));
      }
      b.setAttribute("aria-pressed", String(v.selected === i));
      const where = `Row ${rowOf(i) + 1}, column ${colOf(i) + 1}`;
      b.setAttribute("aria-label", onRug ? `${where}: ${h ? `${h} box${h === 1 ? "" : "es"}` : "height not set"}${v.seen.has(i) ? ", seen by lamp" : ""}` : `${where}: no boxes`);
    });
    for (let line = 0; line < LINES; line++) {
      const b = lamps[line]!;
      b.classList.toggle("on", v.lit.has(line));
      b.classList.toggle("armed", v.armed === line);
      b.setAttribute("aria-label", v.lit.has(line) ? `Lamp on ${lineName(line)}: already lit` : v.armed === line ? `Shine the lamp along ${lineName(line)}: tap again to spend a paw` : `Shine the lamp along ${lineName(line)} (1 paw)`);
    }
  }
  return { node, cells, lamps, set };
}

/** `done`: every stack is set, so a total that is short is wrong. */
export function totalNote(have: number, want: number, done = true): HTMLElement {
  const verdict: Verdict | null = have === want ? "right" : have > want || done ? "wrong" : null;
  const p = el("p", `total${verdict === "right" ? " ok" : ""}`);
  if (verdict) p.append(mark(verdict, verdict === "right" ? "Total matches" : "Total doesn't match"));
  p.append(el("b", "", `${have}`), ` of ${want} boxes`);
  return p;
}
