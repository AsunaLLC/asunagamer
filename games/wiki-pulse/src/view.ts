/** Drawing helpers shared by the game, its results review and its how-to-play demo. */
import { el, verdictMark } from "@purrhaps/game-kit";
import { PAW_SVG } from "@purrhaps/theme";
import { type Box, formatViews, peakOf, seriesPaths, weekAt, xOfDate, xOfWeek, yearTicks, yOf, ZOOM } from "./chart";
import { addDays, daysBetween, formatDate, formatMonth } from "./dates";
import { type Graph, LETTERS, type Source, topWeeks } from "./logic";

const NS = "http://www.w3.org/2000/svg";

/** Build an SVG element from numbers and fixed strings only (never puzzle text). */
function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  parent?: Element,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  parent?.appendChild(node);
  return node;
}

export type Tone = "open" | "hit" | "miss";

export const letter = (g: number) => LETTERS[g] ?? "?";

/** A plain-language summary of a graph for screen readers. */
export function describeGraph(g: number, graph: Graph, source: Source): string {
  const months = topWeeks(graph.views).map((i) => formatMonth(addDays(source.start, i * 7 + 3)));
  const first = graph.views.findIndex((v) => v !== null);
  const silent = first > 0 ? ` No views logged before ${formatMonth(addDays(source.start, first * 7))}.` : "";
  return `Graph ${letter(g)}. Busiest day ${formatViews(graph.peak.views)} views. Biggest weeks: ${months.join(", ")}.${silent}`;
}

export interface ShowOptions {
  tone: Tone;
  zoom?: boolean;
  /** Draw numbered markers for the graph's notes. */
  markers?: boolean;
}

export interface Chart {
  node: HTMLElement;
  show(g: number, graph: Graph, source: Source, opts: ShowOptions): void;
  /** Move the read-out cursor to a week (used by the demo). */
  scrubTo(week: number): void;
}

const BOX: Box = { width: 320, height: 132, left: 4, right: 4, top: 12, bottom: 20 };
const HINT = "Drag across the graph to read the dates.";

/**
 * The big graph. Drag (or use the arrow keys) to move a cursor and read the
 * week and its average daily views.
 */
export function createChart(label = "Graph"): Chart {
  const node = el("div", "chart");
  const frame = node.appendChild(el("div", "chart-frame"));
  frame.tabIndex = 0;
  frame.setAttribute("role", "slider");
  frame.setAttribute("aria-valuemin", "0");
  const summary = node.appendChild(el("p", "sr-only"));
  summary.id = `chart-summary-${Math.random().toString(36).slice(2, 8)}`;
  frame.setAttribute("aria-describedby", summary.id);
  const readout = node.appendChild(el("p", "readout", HINT));
  readout.setAttribute("aria-hidden", "true");

  const root = svg("svg", { viewBox: `0 0 ${BOX.width} ${BOX.height}`, "aria-hidden": "true", focusable: "false" }, frame);
  const base = BOX.height - BOX.bottom;
  const axis = svg("g", { class: "axis" }, root);
  const gapLayer = svg("g", { class: "gaps" }, root);
  const area = svg("path", { class: "area" }, root);
  const line = svg("path", { class: "line" }, root);
  svg("line", { x1: BOX.left, x2: BOX.width - BOX.right, y1: base, y2: base, class: "baseline" }, root);
  const markerLayer = svg("g", { class: "markers" }, root);
  const cursor = svg("g", { class: "cursor", visibility: "hidden" }, root);
  const cursorLine = svg("line", { y1: BOX.top - 6, y2: base, class: "cursor-line" }, cursor);
  const cursorDot = svg("circle", { r: 4.5, class: "cursor-dot" }, cursor);

  let current: { graph: Graph; source: Source; max: number } | null = null;
  let week: number | null = null;

  function text(week: number): string {
    if (!current) return HINT;
    const { graph, source } = current;
    const v = graph.views[week];
    const date = formatDate(addDays(source.start, week * 7));
    return v === null || v === undefined ? `Week of ${date}: no views logged yet` : `Week of ${date}: ${formatViews(v)} views a day`;
  }

  function place(i: number | null) {
    week = i;
    if (!current || i === null) {
      cursor.setAttribute("visibility", "hidden");
      readout.textContent = HINT;
      frame.removeAttribute("aria-valuenow");
      frame.setAttribute("aria-valuetext", HINT);
      return;
    }
    const { graph, max } = current;
    const x = xOfWeek(i, graph.views.length, BOX);
    const v = graph.views[i];
    cursor.setAttribute("visibility", "visible");
    cursorLine.setAttribute("x1", String(x));
    cursorLine.setAttribute("x2", String(x));
    cursorDot.setAttribute("cx", String(x));
    cursorDot.setAttribute("cy", String(v === null || v === undefined ? base : yOf(v, max, BOX)));
    readout.textContent = text(i);
    frame.setAttribute("aria-valuenow", String(i));
    frame.setAttribute("aria-valuetext", text(i));
  }

  const toWeek = (clientX: number) => {
    const rect = root.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * BOX.width;
    return weekAt(x, current?.graph.views.length ?? 1, BOX);
  };

  let dragging = false;
  frame.addEventListener("pointerdown", (e) => {
    if (!current) return;
    dragging = true;
    frame.setPointerCapture?.(e.pointerId);
    place(toWeek(e.clientX));
  });
  frame.addEventListener("pointermove", (e) => {
    if (dragging || e.pointerType === "mouse") place(toWeek(e.clientX));
  });
  const stop = () => {
    dragging = false;
  };
  frame.addEventListener("pointerup", stop);
  frame.addEventListener("pointercancel", stop);

  frame.addEventListener("keydown", (e) => {
    if (!current) return;
    const n = current.graph.views.length;
    const from = week ?? -1;
    const step = e.shiftKey ? 4 : 1;
    const next =
      e.key === "ArrowRight" || e.key === "ArrowUp"
        ? from + step
        : e.key === "ArrowLeft" || e.key === "ArrowDown"
          ? (week ?? n) - step
          : e.key === "PageUp"
            ? from + 13
            : e.key === "PageDown"
              ? (week ?? n) - 13
              : e.key === "Home"
                ? 0
                : e.key === "End"
                  ? n - 1
                  : null;
    if (next === null) return;
    e.preventDefault();
    place(Math.min(n - 1, Math.max(0, next)));
  });

  return {
    node,
    scrubTo: (i) => place(i),
    show(g, graph, source, opts) {
      const top = peakOf(graph.views);
      const max = opts.zoom ? Math.max(1, Math.round(top / ZOOM)) : top;
      current = { graph, source, max };
      node.className = `chart tone-${opts.tone}${opts.zoom ? " zoomed" : ""}`;
      frame.setAttribute("aria-label", `${label} ${letter(g)} timeline`);
      frame.setAttribute("aria-valuemax", String(graph.views.length - 1));
      summary.textContent = describeGraph(g, graph, source);

      const paths = seriesPaths(graph.views, max, BOX);
      area.setAttribute("d", paths.area);
      line.setAttribute("d", paths.line);

      gapLayer.replaceChildren();
      for (const [x0, x1] of paths.gaps) {
        svg("line", { x1: x0, x2: x1, y1: base - 1, y2: base - 1, class: "gap-line" }, gapLayer);
        if (x1 - x0 >= 70) {
          const t = svg("text", { x: (x0 + x1) / 2, y: base - 8, class: "gap-label", "text-anchor": "middle" }, gapLayer);
          t.textContent = "no views logged";
        }
      }

      axis.replaceChildren();
      const win = { start: source.start, weeks: source.weeks };
      for (const tick of yearTicks(win, BOX)) {
        svg("line", { x1: tick.x, x2: tick.x, y1: BOX.top - 4, y2: base + 4, class: "tick" }, axis);
        const t = svg("text", { x: tick.mid, y: BOX.height - 5, class: "year", "text-anchor": "middle" }, axis);
        t.textContent = tick.label;
      }

      markerLayer.replaceChildren();
      if (opts.markers) {
        graph.notes.forEach((note, k) => {
          const i = Math.floor(daysBetween(source.start, note.date) / 7);
          const v = graph.views[i] ?? 0;
          const x = Math.min(BOX.width - 9, Math.max(9, xOfDate(note.date, win, BOX)));
          const y = Math.max(BOX.top - 3, Math.min(base - 14, yOf(v, max, BOX) - 10));
          const m = svg("g", { class: "marker" }, markerLayer);
          svg("circle", { cx: x, cy: y, r: 7.5 }, m);
          const t = svg("text", { x, y: y + 3.6, "text-anchor": "middle" }, m);
          t.textContent = String(k + 1);
        });
      }
      place(week !== null && week < graph.views.length ? week : null);
    },
  };
}

/** How a graph in the progress row ended: right, its answer shown, or still open. */
export type StepState = "right" | "shown" | null;

export interface Steps {
  node: HTMLElement;
  /** `current` is the graph on screen; `done[g]` says how graph g ended. */
  update(current: number, done: StepState[]): void;
}

/** Progress through the five graphs: "2 / 5" and a lettered step for each graph. Not interactive. */
export function progressSteps(count: number): Steps {
  const node = el("div", "steps");
  const counter = node.appendChild(el("p", "steps-count"));
  const list = node.appendChild(el("ol", "steps-list"));
  list.setAttribute("aria-hidden", "true");
  const items = Array.from({ length: count }, (_, g) => list.appendChild(el("li", "step", letter(g))));
  return {
    node,
    update(current, done) {
      counter.textContent = `${current + 1} / ${count}`;
      // A paragraph can't carry a label; as an image its label is what screen readers say for "2 / 5".
      counter.setAttribute("role", "img");
      counter.setAttribute("aria-label", `Graph ${current + 1} of ${count}`);
      items.forEach((li, g) => {
        const state = done[g] ?? null;
        li.className = `step${state ? ` done ${state}` : ""}${g === current ? " current" : ""}`;
        // A settled graph shows its mark in place of its letter: a paw if it was matched, an X if its answer was shown.
        if (state) li.replaceChildren(markIcon(state === "right" ? "hit" : "miss"));
        else li.textContent = letter(g);
      });
    },
  };
}

/** Right is a purple paw, wrong the shared red X (`@purrhaps/game-kit` verdict marks). Decorative: labels say it in words. */
export function markIcon(kind: "hit" | "miss"): HTMLElement {
  if (kind === "miss") return verdictMark("wrong");
  const mark = verdictMark("right");
  mark.innerHTML = PAW_SVG; // static SVG from the theme
  return mark;
}

/** The subject card a player picks before pouncing. */
export function subjectButton(name: string, kind: string): HTMLButtonElement {
  const b = el("button", "subject");
  b.type = "button";
  // Spaces between the parts (not rendered in the flex button) keep the visible words apart for label-in-name checks.
  b.append(el("span", "subject-name", name), " ", el("span", "subject-kind", kind), " ", el("span", "subject-tag"));
  return b;
}

/** The numbered list of notes that goes with a chart's markers. */
export function notesList(graph: Graph): HTMLOListElement {
  const list = el("ol", "notes");
  for (const note of graph.notes) {
    const li = list.appendChild(el("li"));
    li.appendChild(el("b", "", formatDate(note.date)));
    li.appendChild(document.createTextNode(` ${note.text}`));
  }
  return list;
}
