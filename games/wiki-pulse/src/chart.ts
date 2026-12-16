/** Chart geometry for the traffic graphs. Pure numbers in, SVG path strings out. */
import { addDays, daysBetween } from "./dates";

export interface Box {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Window {
  start: string;
  weeks: number;
}

/** How far "Zoom in" magnifies the quiet weeks (spikes are clipped). */
export const ZOOM = 8;

const r1 = (n: number) => Math.round(n * 10) / 10;

export function peakOf(views: readonly (number | null)[]): number {
  return Math.max(0, ...views.map((v) => v ?? 0));
}

function plotWidth(box: Box): number {
  return box.width - box.left - box.right;
}

/** Centre of week `i`. */
export function xOfWeek(i: number, weeks: number, box: Box): number {
  return box.left + ((i + 0.5) * plotWidth(box)) / weeks;
}

/** Where a date falls on the x axis. */
export function xOfDate(iso: string, win: Window, box: Box): number {
  return box.left + (daysBetween(win.start, iso) / (win.weeks * 7)) * plotWidth(box);
}

/** The week under an x position, clamped to the window. */
export function weekAt(x: number, weeks: number, box: Box): number {
  const i = Math.floor(((x - box.left) / plotWidth(box)) * weeks);
  return Math.min(weeks - 1, Math.max(0, i));
}

export function yOf(value: number, max: number, box: Box): number {
  const h = box.height - box.top - box.bottom;
  return box.top + h * (1 - Math.min(value, max) / (max || 1));
}

export interface Paths {
  /** The curve, one sub-path per run of weeks with data. */
  line: string;
  /** The same runs closed down to the baseline, for the fill. */
  area: string;
  /** Runs of weeks with no data, as [x0, x1] spans. */
  gaps: [number, number][];
}

/** Paths for a series scaled so `max` touches the top. Values above `max` are clipped. */
export function seriesPaths(views: readonly (number | null)[], max: number, box: Box): Paths {
  const n = views.length;
  const base = r1(box.height - box.bottom);
  const runs: [number, number][][] = [];
  const gaps: [number, number][] = [];
  let run: [number, number][] | null = null;
  let gapStart: number | null = null;
  views.forEach((v, i) => {
    const x = r1(xOfWeek(i, n, box));
    if (v === null) {
      run = null;
      if (gapStart === null) gapStart = i;
      return;
    }
    if (gapStart !== null) {
      gaps.push([r1(box.left + (gapStart * plotWidth(box)) / n), r1(box.left + (i * plotWidth(box)) / n)]);
      gapStart = null;
    }
    if (!run) runs.push((run = []));
    run.push([x, r1(yOf(v, max, box))]);
  });
  if (gapStart !== null) gaps.push([r1(box.left + (gapStart * plotWidth(box)) / n), r1(box.width - box.right)]);
  const line = runs.map((pts) => pts.map(([x, y], k) => `${k ? "L" : "M"}${x} ${y}`).join("")).join("");
  const area = runs
    .map((pts) => {
      const first = pts[0]!;
      const last = pts[pts.length - 1]!;
      return `M${first[0]} ${base}${pts.map(([x, y]) => `L${x} ${y}`).join("")}L${last[0]} ${base}Z`;
    })
    .join("");
  return { line, area, gaps };
}

export interface YearTick {
  /** x of 1 January. */
  x: number;
  /** x to centre the year label on. */
  mid: number;
  label: string;
}

/** One tick per 1 January inside the window, labelled mid-year. */
export function yearTicks(win: Window, box: Box): YearTick[] {
  const end = addDays(win.start, win.weeks * 7);
  const first = Number(win.start.slice(0, 4));
  const last = Number(end.slice(0, 4));
  const ticks: YearTick[] = [];
  for (let y = first; y <= last; y++) {
    const from = `${y}-01-01` < win.start ? win.start : `${y}-01-01`;
    const to = `${y + 1}-01-01` > end ? end : `${y + 1}-01-01`;
    if (daysBetween(from, to) < 120) continue;
    ticks.push({ x: r1(xOfDate(from, win, box)), mid: r1((xOfDate(from, win, box) + xOfDate(to, win, box)) / 2), label: String(y) });
  }
  return ticks;
}

/** "8.8M", "254K", "7.2K", "940" */
export function formatViews(n: number): string {
  const one = (x: number) => (x < 10 ? (Math.round(x * 10) / 10).toString() : Math.round(x).toString());
  if (n >= 999_500) return `${one(n / 1_000_000)}M`;
  if (n >= 999.5) return `${one(n / 1_000)}K`;
  return String(Math.round(n));
}
