/** Purrcession's pieces, shared by the live game and the how-to-play demo. */
import { el, verdictMark, type Verdict } from "@purrhaps/game-kit";
import { VERDICT_WORDS } from "@purrhaps/theme";
import { monthNumber, type Puzzle } from "./content";
import type { Mark } from "./logic";

const SVG = "http://www.w3.org/2000/svg";
/** The plot's drawing box; the SVG stretches to fit, strokes don't. */
const W = 1000;
const H = 300;
const PAD = 18;

export const LETTERS = ["A", "B", "C", "D"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const VERDICT: Record<Mark, Verdict> = { right: "right", close: "close", off: "wrong" };
export const MARK_WORD: Record<Mark, string> = { right: "Right", close: "Close", off: "Off" };

/** "Oct 1987" for a month index on the chart. */
export function monthLabel(puzzle: Puzzle, index: number): string {
  const n = monthNumber(puzzle.start) + index;
  return `${MONTHS[n % 12]} ${Math.floor(n / 12)}`;
}

/** Percent across the chart for a month index. */
export const xOf = (index: number, months: number) => (100 * index) / (months - 1);
/** The month index under a pointer at `clientX` over `box`. */
export function monthAt(clientX: number, box: DOMRect, from: number, to: number): number {
  const f = Math.max(0, Math.min(1, (clientX - box.left) / Math.max(1, box.width)));
  return Math.round(from + f * (to - from));
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

/** The line through `values[from..to]`, scaled to the whole series' range so zoom and chart agree. */
function linePath(values: readonly number[], from: number, to: number): string {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pts: string[] = [];
  for (let i = from; i <= to; i++) {
    const x = ((i - from) / (to - from)) * W;
    const y = PAD + (1 - (values[i]! - lo) / (hi - lo)) * (H - 2 * PAD);
    pts.push(`${i === from ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join("");
}

/** Month indexes of the Januaries in years divisible by `every`. */
function januaries(puzzle: Puzzle, every: number, from = 0, to = puzzle.values.length - 1): number[] {
  const start = monthNumber(puzzle.start);
  const out: number[] = [];
  for (let i = from; i <= to; i++) {
    const n = start + i;
    if (n % 12 === 0 && (n / 12) % every === 0) out.push(i);
  }
  return out;
}

function plotSvg(puzzle: Puzzle, from: number, to: number, grid: number[]) {
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", "aria-hidden": "true", focusable: "false" });
  for (const g of grid) {
    const x = ((g - from) / (to - from)) * W;
    s.append(svg("line", { x1: x, x2: x, y1: 0, y2: H, class: "grid", "vector-effect": "non-scaling-stroke" }));
  }
  s.append(svg("path", { d: linePath(puzzle.values, from, to), class: "line", "vector-effect": "non-scaling-stroke" }));
  return s;
}

const fmt = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toString() : String(Math.round(v * 10) / 10));

export interface ChartOptions {
  /** Pins by event index (null = still in the tray). */
  pins: readonly (number | null)[];
  /** Card letter for each event index. */
  letters: readonly string[];
  selected?: number | null;
  /** A card being dragged over the chart, shown as a ghost line. */
  preview?: number | null;
  /** Marks from the last check, by event index. */
  marks?: readonly Mark[] | null;
  /** Review: label the 5-year lines and show where each event really was. */
  answers?: readonly number[];
}

/** Badge rows for pins, so close pins don't cover each other. */
function rows(xs: { i: number; x: number }[]): Map<number, number> {
  const out = new Map<number, number>();
  const last = [-99, -99];
  for (const p of [...xs].sort((a, b) => a.x - b.x)) {
    const row = p.x - last[0]! >= 9 ? 0 : p.x - last[1]! >= 9 ? 1 : 0;
    last[row] = p.x;
    out.set(p.i, row);
  }
  return out;
}

function badge(letter: string, x: number, row: number, cls: string) {
  const b = el("span", `badge ${cls}`, letter);
  b.style.left = `${x}%`;
  b.dataset.row = String(row);
  b.setAttribute("aria-hidden", "true");
  return b;
}

/** The chart: title, value range, 5-year lines, the line itself and the pins. */
export function chartView(puzzle: Puzzle, opts: ChartOptions) {
  const n = puzzle.values.length;
  const wrap = el("figure", "chart");
  const head = el("figcaption", "chart-title");
  head.append(el("strong", "", puzzle.series), el("span", "", ` (${puzzle.unit})`));
  const rail = el("div", "rail");
  const plot = el("div", "plot");
  plot.dataset.plot = "";
  const grid = januaries(puzzle, 5);
  plot.append(plotSvg(puzzle, 0, n - 1, grid));
  const hi = el("span", "axis hi", fmt(Math.max(...puzzle.values)));
  const lo = el("span", "axis lo", fmt(Math.min(...puzzle.values)));
  plot.append(hi, lo);
  const placed = opts.pins.flatMap((m, i) => (m === null ? [] : [{ i, x: xOf(m, n) }]));
  const answers = opts.answers ?? null;
  if (answers) {
    const ax = answers.map((m, i) => ({ i, x: xOf(m, n) }));
    const r = rows(ax);
    for (const { i, x } of ax) {
      const line = el("span", "answer-line");
      line.style.left = `${x}%`;
      plot.append(line);
      rail.append(badge(opts.letters[i]!, x, r.get(i)!, "answer"));
    }
    for (const { i, x } of placed) {
      const line = el("span", "pin-line yours");
      line.style.left = `${x}%`;
      const tag = el("span", "pin-tag", opts.letters[i]!);
      line.append(tag);
      plot.append(line);
    }
    const years = el("div", "years");
    const start = monthNumber(puzzle.start);
    // Every 5-year line has room on a wide screen; a phone labels every other one.
    const labelled = grid.length > 6 ? januaries(puzzle, 10) : grid;
    for (const g of labelled) {
      const x = xOf(g, n);
      const y = el("span", x < 6 ? "first" : x > 94 ? "last" : "", String(Math.floor((start + g) / 12)));
      y.style.left = `${x}%`;
      years.append(y);
    }
    wrap.append(head, rail, plot, years);
  } else {
    const r = rows(placed);
    for (const { i, x } of placed) {
      const mark = opts.marks?.[i];
      const cls = [i === opts.selected ? "selected" : "", mark ? mark : ""].join(" ");
      const line = el("span", `pin-line ${cls}`);
      line.style.left = `${x}%`;
      plot.append(line);
      rail.append(badge(opts.letters[i]!, x, r.get(i)!, cls));
    }
    if (opts.preview !== null && opts.preview !== undefined) {
      const ghost = el("span", "pin-line preview");
      ghost.style.left = `${xOf(opts.preview, n)}%`;
      plot.append(ghost);
    }
    wrap.append(head, rail, plot);
  }
  wrap.setAttribute("aria-label", `${puzzle.series}, ${puzzle.unit}, ${Math.round(n / 12)} years of monthly data with the dates hidden`);
  return wrap;
}

/** Spoken position of a pin: where it sits along the chart and the line's value there (no dates: they're hidden). */
export function pinText(puzzle: Puzzle, letter: string, pin: number): string {
  return `${letter} at month ${pin + 1} of ${puzzle.values.length}, ${fmt(puzzle.values[pin]!)} ${puzzle.unit}`;
}

/** How many months either side of the pin the zoom shows. */
export const ZOOM_SPAN = 30;

export function zoomWindow(centre: number, months: number): [number, number] {
  const from = Math.max(0, Math.min(months - 1 - 2 * ZOOM_SPAN, centre - ZOOM_SPAN));
  return [from, Math.min(months - 1, from + 2 * ZOOM_SPAN)];
}

/** The fine-tune strip: five years around the selected pin, with a tick every January. */
export function zoomView(puzzle: Puzzle, pin: number | null, letter: string, centre: number) {
  const box = el("div", "zoom-plot");
  box.dataset.zoom = "";
  if (pin === null) {
    box.classList.add("empty");
    box.append(el("span", "zoom-hint", "Tap a placed event to fine-tune it"));
    return box;
  }
  const [from, to] = zoomWindow(centre, puzzle.values.length);
  box.dataset.from = String(from);
  box.dataset.to = String(to);
  box.append(plotSvg(puzzle, from, to, januaries(puzzle, 1, from, to)));
  if (pin >= from && pin <= to) {
    const line = el("span", "pin-line selected");
    line.style.left = `${(100 * (pin - from)) / (to - from)}%`;
    line.append(el("span", "pin-tag", letter));
    box.append(line);
  }
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `Fine-tune event ${letter}: drag here, or use the month buttons`);
  return box;
}

/** One event card: letter, words and, after a check, its mark. */
export function cardView(letter: string, label: string, opts: { placed: boolean; selected: boolean; mark?: Mark | null }) {
  const card = el("button", `card${opts.placed ? " placed" : ""}${opts.selected ? " selected" : ""}`);
  card.type = "button";
  card.append(el("span", "letter", letter), " ", el("span", "label", label)); // the space only separates words for screen readers (grid)
  if (opts.mark) card.append(verdictMark(VERDICT[opts.mark], `${MARK_WORD[opts.mark]}`));
  card.setAttribute("aria-pressed", String(opts.selected));
  const where = opts.placed ? "on the chart" : "not placed yet";
  card.setAttribute("aria-label", `${letter}: ${label}, ${where}${opts.mark ? `, marked ${MARK_WORD[opts.mark].toLowerCase()}` : ""}`);
  return card;
}

/** The legend for check marks, so colour is never the only signal. */
export function markKey() {
  const key = el("p", "key");
  key.append(
    verdictMark("right", VERDICT_WORDS.right), el("span", "", "within 6 months "),
    verdictMark("close", VERDICT_WORDS.close), el("span", "", "within 2 years "),
    verdictMark("wrong", "Off"), el("span", "", "further"),
  );
  return key;
}
