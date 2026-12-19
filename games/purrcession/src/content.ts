/**
 * Purrcession's daily payload: one monthly data series (a window of 25 to 50
 * years) and four dated events to place on it.
 * DOM-free: `pnpm assemble` and the mewtex-daily skill import it too.
 */
import type { ContentKeys } from "@purrhaps/core";

export interface Event {
  /** What happened, in our own words, with no year or level. */
  label: string;
  /** The month it happened, "YYYY-MM". */
  month: string;
  /** The Wikipedia article the date comes from, credited in the review. */
  wiki: string;
}

export interface Puzzle {
  /** What the chart shows, e.g. "US unemployment rate". */
  series: string;
  /** The y-axis unit, e.g. "%" or "$ per barrel". */
  unit: string;
  /** The citation shown in the review, e.g. "U.S. Bureau of Labor Statistics, series LNS14000000". */
  source: string;
  /** The first month on the chart, "YYYY-MM". */
  start: string;
  /** One value per month from `start`. */
  values: number[];
  /** Exactly four events, in any order: the game shuffles the cards. */
  events: Event[];
}

export const EVENTS = 4;
/** The chart spans 25 to 50 years. */
export const MIN_MONTHS = 300;
export const MAX_MONTHS = 600;
/** Events sit at least this many months apart, and this far from either edge. */
export const MIN_GAP = 24;
export const EDGE = 6;

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
/** A year in a label ("1987", "'87") would give the answer away. */
const YEARISH = /\b(1[5-9]|20)\d\d\b|['\u2019]\d\d\b|\b\d0s\b/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function text(v: unknown, max: number, what: string): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new Error(`${what} must be 1–${max} characters`);
  return v.trim();
}

/** Months since year 0 for "YYYY-MM". */
export function monthNumber(month: string): number {
  const m = MONTH.exec(month);
  if (!m) throw new Error(`"${month}" is not a YYYY-MM month`);
  return Number(m[1]) * 12 + Number(m[2]) - 1;
}

/** "YYYY-MM" for months since year 0. */
export function monthName(n: number): string {
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
}

/** Where an event sits on the chart: months after `start`. */
export function eventIndex(puzzle: Puzzle, event: Event): number {
  return monthNumber(event.month) - monthNumber(puzzle.start);
}

export function truths(puzzle: Puzzle): number[] {
  return puzzle.events.map((e) => eventIndex(puzzle, e));
}

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isRecord(raw)) throw new Error("expected { series, unit, source, start, values, events }");
  const series = text(raw.series, 48, "series");
  const unit = text(raw.unit, 16, "unit");
  const source = text(raw.source, 160, "source");
  const start = text(raw.start, 7, "start");
  monthNumber(start);
  const { values } = raw;
  if (!Array.isArray(values) || values.length < MIN_MONTHS || values.length > MAX_MONTHS) {
    throw new Error(`values must hold ${MIN_MONTHS}–${MAX_MONTHS} monthly numbers`);
  }
  if (!values.every((v) => typeof v === "number" && Number.isFinite(v))) throw new Error("values must be finite numbers");
  if (Math.max(...values) === Math.min(...values)) throw new Error("values must not be flat");
  if (!Array.isArray(raw.events) || raw.events.length !== EVENTS) throw new Error(`expected exactly ${EVENTS} events`);
  const events = raw.events.map((e, i): Event => {
    const where = `event ${i + 1}`;
    if (!isRecord(e)) throw new Error(`${where} must be an object`);
    const label = text(e.label, 64, `${where}: label`);
    if (YEARISH.test(label)) throw new Error(`${where}: the label must not give the year`);
    const month = text(e.month, 7, `${where}: month`);
    monthNumber(month);
    return { label, month, wiki: text(e.wiki, 100, `${where}: wiki`) };
  });
  const puzzle: Puzzle = { series, unit, source, start, values: values as number[], events };
  const at = truths(puzzle);
  at.forEach((t, i) => {
    if (t < EDGE || t > values.length - 1 - EDGE) throw new Error(`event ${i + 1} must sit at least ${EDGE} months inside the chart`);
  });
  const sorted = [...at].sort((a, b) => a - b);
  if (sorted.some((t, i) => i > 0 && t - sorted[i - 1]! < MIN_GAP)) throw new Error(`events must be at least ${MIN_GAP} months apart`);
  if (new Set(events.map((e) => e.label.toLowerCase())).size !== EVENTS) throw new Error("event labels must be distinct");
  if (new Set(events.map((e) => e.wiki.toLowerCase())).size !== EVENTS) throw new Error("events must come from four different articles");
  return puzzle;
}

/** The answer is the chart and its four dated events; the options are the events, so the same four can't come back. */
export function contentKeys(p: Puzzle): ContentKeys {
  const keyed = p.events.map((e) => `${e.wiki} ${e.month}`).sort();
  return { answer: `${p.series} ${p.start}: ${keyed.join(", ")}`, options: keyed };
}
