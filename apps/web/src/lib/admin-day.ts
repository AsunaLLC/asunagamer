/** What the dashboard's Today section says about one puzzle day. DOM-free, so it can be unit tested. */
import { type CatalogDay, dateForPuzzleNumber, PUZZLE_TIME_ZONE } from "@purrhaps/core";
import { compact, type DayActivity, type DayCounts, percent, type PuzzleCounts } from "./admin-data";

/** Fewer finishes than this and a percentage would mean nothing: show the counts. */
export const MIN_FOR_PERCENT = 10;

const NONE: PuzzleCounts = { loads: 0, starts: 0, finishes: 0, wins: 0, avgScore: null };

/** "Today · Day 6 · Tue, Dec 29" */
export function dayTitle(number: number, today: number): string {
  const date = new Date(`${dateForPuzzleNumber(number)}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
  });
  const name = number === today ? "Today · " : number === today - 1 ? "Yesterday · " : "";
  return `${name}Day ${number} · ${date}`;
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: PUZZLE_TIME_ZONE });

/** Which two stretches of time are being compared, in a sentence. */
export function comparisonText(a: DayActivity): string {
  if (!a.current) return "Events are kept for 90 days, so this day's counts are gone.";
  const what = a.today ? `So far today, up to ${clock(a.now)} in Seattle` : "The full day";
  if (a.previous) return a.today ? `${what}, compared with yesterday up to the same time.` : `${what}, compared with the full day before (Day ${a.number - 1}).`;
  return a.number === 1 ? `${what}. Day 1 has no day before it.` : `${what}. The day before is over 90 days old, so its counts are gone.`;
}

/** What the day before is called next to one of its numbers. */
export function previousLabel(a: DayActivity): string {
  return a.today ? `Yesterday by ${clock(a.now)}` : `Day ${a.number - 1}`;
}

/**
 * Devices that started, at least. A start is only recorded when a game reports
 * a first guess, and some report only wrong ones or none, so a clean win can
 * finish without one. Whoever finished did start.
 */
export function startedAtLeast(c: PuzzleCounts): number {
  return Math.max(c.starts, c.finishes);
}

export function winText(c: PuzzleCounts): string {
  if (c.finishes === 0) return "–";
  return c.finishes < MIN_FOR_PERCENT ? `${c.wins} of ${c.finishes}` : `${percent(c.wins, c.finishes)}%`;
}

export interface PuzzleLine {
  slot: number;
  title: string;
  counts: PuzzleCounts;
}

/** The day's own puzzles in order, zeros for any nobody opened. */
export function puzzleLines(day: CatalogDay, counts: DayCounts | null): PuzzleLine[] {
  return [...day.puzzles]
    .sort((a, b) => a.slot - b.slot)
    .map((p) => ({ slot: p.slot, title: p.title, counts: counts?.puzzles.get(p.puzzleId) ?? NONE }));
}

const count = (n: number, one: string, many: string) => `${compact(n)} ${n === 1 ? one : many}`;

/** "Yesterday by 1:41 PM, puzzle 1 was Purrlap: 6 opens, 2 finished." */
export function previousPuzzleText(a: DayActivity, p: PuzzleLine): string {
  return `${previousLabel(a)}, puzzle ${p.slot} was ${p.title}: ${count(p.counts.loads, "open", "opens")}, ${compact(p.counts.finishes)} finished.`;
}
