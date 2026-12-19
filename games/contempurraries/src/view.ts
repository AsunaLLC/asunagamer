/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import type { Dot, Person } from "./logic";

const SVG_NS = "http://www.w3.org/2000/svg";

export type LineKind = "line" | "wrong-line" | "wrong-gap";

export interface WebLine {
  a: number;
  b: number;
  /** A line in the web; a line drawn where there should be none (review); or a missing line (review). */
  kind: LineKind;
}

/**
 * The web: lines (an SVG behind) and one dot per entry, each a drop target holding
 * whatever `fill(dot)` returns (a name tag, or nothing for an empty dot).
 */
export function webView(dots: readonly Dot[], lines: readonly WebLine[], fill: (dot: number) => HTMLElement | null, opts: { targets?: boolean; label?: string } = {}): HTMLElement {
  const box = el("div", "web");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", opts.label ?? "The web");
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("web-lines");
  for (const l of lines) {
    const a = dots[l.a]!;
    const b = dots[l.b]!;
    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("x1", String(a.x));
    line.setAttribute("y1", String(a.y));
    line.setAttribute("x2", String(b.x));
    line.setAttribute("y2", String(b.y));
    line.setAttribute("vector-effect", "non-scaling-stroke");
    line.classList.add(l.kind);
    svg.appendChild(line);
  }
  const inner = box.appendChild(el("div", "web-inner"));
  inner.appendChild(svg);
  dots.forEach((d, i) => {
    const spot = inner.appendChild(el("div", "spot"));
    spot.style.left = `${d.x}%`;
    spot.style.top = `${d.y}%`;
    const content = fill(i);
    if (opts.targets !== false) {
      spot.dataset.placeTarget = `dot-${i}`;
    }
    if (content) spot.appendChild(content);
    else {
      const empty = spot.appendChild(el("button", "dot"));
      empty.type = "button";
      empty.tabIndex = opts.targets === false ? -1 : 0;
      empty.setAttribute("aria-label", `Empty dot ${i + 1}, joined to ${joinedCount(lines, i)} others`);
    }
  });
  return box;
}

const joinedCount = (lines: readonly WebLine[], dot: number) => lines.filter((l) => l.kind === "line" && (l.a === dot || l.b === dot)).length;

/** A name: the thing players drag onto a dot. */
export function nameTag(name: string, person: number, className = ""): HTMLButtonElement {
  const b = el("button", `tag${className ? ` ${className}` : ""}`, name);
  b.type = "button";
  b.dataset.placeItem = String(person);
  return b;
}

/** A name shown on a dot in the review: not draggable. */
export function fixedTag(name: string, className = ""): HTMLElement {
  return el("span", `tag fixed${className ? ` ${className}` : ""}`, name);
}

/** One check in the log: its number and how many pairs were right. */
export function checkChip(n: number, right: number, total: number): HTMLElement {
  const chip = el("li", right === total ? "check-chip hit" : "check-chip");
  chip.appendChild(el("b", "", String(n)));
  chip.appendChild(el("span", "", `${right}/${total} pairs`));
  chip.setAttribute("aria-label", `Check ${n}: ${right} of ${total} pairs right`);
  return chip;
}

/** Year label: negative years are BCE. */
export const yearText = (y: number) => (y < 0 ? `${-y} BCE` : String(y));

/** Everyone's lifetime as a bar on one time axis, earliest birth first (the review). */
export function lifespans(people: readonly Pick<Person, "name" | "born" | "died">[]): HTMLElement {
  const sorted = [...people].sort((a, b) => a.born - b.born || a.died - b.died);
  const from = Math.min(...sorted.map((p) => p.born));
  const to = Math.max(...sorted.map((p) => p.died));
  const span = Math.max(1, to - from);
  const list = el("ol", "lives-chart");
  list.setAttribute("aria-label", "Lifetimes");
  for (const p of sorted) {
    const row = list.appendChild(el("li", "life"));
    row.setAttribute("aria-label", `${p.name}: ${yearText(p.born)} to ${yearText(p.died)}`);
    row.appendChild(el("span", "life-name", p.name));
    const track = row.appendChild(el("span", "life-track"));
    const bar = track.appendChild(el("span", "life-bar"));
    bar.style.left = `${((p.born - from) / span) * 100}%`;
    bar.style.width = `${((p.died - p.born) / span) * 100}%`;
    row.appendChild(el("span", "life-years", `${yearText(p.born)}–${yearText(p.died)}`));
  }
  return list;
}
