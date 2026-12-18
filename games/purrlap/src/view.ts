/** Drawing the loops and the sorting rows. Used by the game and by the how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";
import { LOOP_LETTERS, type Puzzle, regionName, RINGS, wrongLoops } from "./logic";

const SVG = "http://www.w3.org/2000/svg";
export const LOOP_COLORS = [PALETTE.purple, PALETTE.tangerine, PALETTE.pink] as const;
export const LOOP_NAMES = LOOP_LETTERS;

const TICK = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CROSS = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>`;

/** A tick or a cross, so right and wrong never rest on colour alone. */
function mark(right: boolean): HTMLElement {
  const span = el("span", `mark ${right ? "right" : "wrong"}`);
  span.innerHTML = right ? TICK : CROSS;
  return span;
}
const CIRCLES: [number, number][] = [
  [112, 104],
  [188, 104],
  [150, 170],
];
const R = 80;
/** Where things in each region are drawn (region = bitmask of loops). */
const SPOTS: Record<number, [number, number]> = {
  1: [72, 80],
  2: [228, 80],
  4: [150, 226],
  3: [150, 66],
  5: [104, 158],
  6: [196, 158],
  7: [150, 128],
};

export interface Diagram {
  node: HTMLElement;
  /** `errors` adds each loop's wrong-side count from a check; `title` names what the diagram shows. */
  set(p: Puzzle, placement: readonly number[], errors?: readonly number[], title?: string): void;
}

export function createDiagram(): Diagram {
  const node = el("div", "diagram");
  const heading = node.appendChild(el("p", "diagram-title"));
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 300 262");
  svg.setAttribute("aria-hidden", "true");
  node.appendChild(svg);
  const outside = node.appendChild(el("div", "outside"));
  const legend = node.appendChild(el("ol", "legend"));

  function set(p: Puzzle, placement: readonly number[], errors?: readonly number[], title?: string) {
    heading.hidden = !title;
    heading.textContent = title ?? "";
    svg.replaceChildren();
    CIRCLES.forEach(([cx, cy], r) => {
      const c = document.createElementNS(SVG, "circle");
      c.setAttribute("cx", String(cx));
      c.setAttribute("cy", String(cy));
      c.setAttribute("r", String(R));
      c.setAttribute("fill", LOOP_COLORS[r]!);
      c.setAttribute("fill-opacity", "0.16");
      c.setAttribute("stroke", LOOP_COLORS[r]!);
      c.setAttribute("stroke-width", "5");
      svg.appendChild(c);
    });
    const byRegion = new Map<number, string[]>();
    placement.forEach((m, i) => {
      if (m < 0) return;
      byRegion.set(m, [...(byRegion.get(m) ?? []), p.items[i]!.label]);
    });
    for (const [mask, labels] of byRegion) {
      if (mask === 0) continue;
      const [x, y] = SPOTS[mask]!;
      labels.forEach((label, k) => {
        const t = document.createElementNS(SVG, "text");
        t.setAttribute("x", String(x));
        t.setAttribute("y", String(y + (k - (labels.length - 1) / 2) * 13));
        t.setAttribute("class", "token");
        t.textContent = label;
        svg.appendChild(t);
      });
    }
    outside.replaceChildren(el("b", "", "Outside all three: "), (byRegion.get(0) ?? []).join(", ") || "nothing yet");
    legend.replaceChildren();
    p.rings.forEach((ring, r) => {
      const li = legend.appendChild(el("li", "loop"));
      li.style.setProperty("--loop", LOOP_COLORS[r]!);
      li.append(el("span", "chip", LOOP_NAMES[r]!), el("span", "loop-name", ring));
      if (errors) {
        const n = errors[r]!;
        const off = li.appendChild(el("span", `off${n ? "" : " zero"}`));
        off.append(mark(n === 0), `${n} on wrong side`);
      }
    });
  }
  return { node, set };
}

export interface Rows {
  node: HTMLElement;
  buttons: HTMLButtonElement[][];
  set(p: Puzzle, placement: readonly number[], locked: boolean): void;
}

/** One row per thing: three loop toggles and "none". */
export function createRows(p: Puzzle, onToggle?: (item: number, loop: number | "none") => void): Rows {
  const node = el("ol", "rows");
  node.setAttribute("aria-label", "The eight things");
  const buttons = p.items.map((item, i) => {
    const li = node.appendChild(el("li", "row"));
    li.appendChild(el("span", "label", item.label));
    const bs: HTMLButtonElement[] = [];
    for (let r = 0; r <= RINGS; r++) {
      const b = li.appendChild(el("button", r < RINGS ? "toggle" : "toggle none", r < RINGS ? LOOP_NAMES[r]! : "None"));
      b.type = "button";
      if (r < RINGS) b.style.setProperty("--loop", LOOP_COLORS[r]!);
      if (onToggle) b.addEventListener("click", () => onToggle(i, r < RINGS ? r : "none"));
      else b.tabIndex = -1;
      bs.push(b);
    }
    return bs;
  });
  function set(puzzle: Puzzle, placement: readonly number[], locked: boolean) {
    buttons.forEach((bs, i) => {
      const m = placement[i]!;
      const label = puzzle.items[i]!.label;
      bs.forEach((b, r) => {
        const on = r < RINGS ? m >= 0 && ((m >> r) & 1) === 1 : m === 0;
        b.setAttribute("aria-pressed", String(on));
        b.disabled = locked;
        b.setAttribute("aria-label", r < RINGS ? `${label}: ${puzzle.rings[r]}` : `${label}: none of the three`);
      });
      bs[0]!.parentElement!.classList.toggle("unsorted", m < 0);
    });
  }
  return { node, buttons, set };
}

/** The finished review: one line per thing, the player's pick against the answer. */
export function createReview(p: Puzzle, picks: readonly number[], truth: readonly number[], title: string): { node: HTMLElement; rows: HTMLElement[] } {
  const node = el("section", "review");
  node.appendChild(el("p", "review-title", title));
  const list = node.appendChild(el("ol", "verdicts"));
  const rows = p.items.map((item, i) => {
    const off = wrongLoops(picks[i]!, truth[i]!);
    const li = list.appendChild(el("li", `verdict ${off === 0 ? "right" : "wrong"}`));
    li.appendChild(mark(off === 0));
    const text = li.appendChild(el("span", "verdict-text"));
    const head = text.appendChild(el("span", "verdict-head"));
    head.append(el("b", "", item.label), el("span", "verdict-word", off === 0 ? "Right" : `${off} ${off === 1 ? "loop" : "loops"} wrong`));
    text.appendChild(el("span", "verdict-detail", `Your pick: ${regionName(picks[i]!)} · Answer: ${regionName(truth[i]!)}`));
    return li;
  });
  return { node, rows };
}
