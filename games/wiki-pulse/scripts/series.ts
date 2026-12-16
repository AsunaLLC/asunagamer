/** Pure helpers for turning Wikimedia daily pageviews into a puzzle series. */

import { addDays } from "../src/dates";

/**
 * Average daily views for each 7-day bucket starting at `start`, rounded.
 * Days the API has no row for are skipped; a bucket with no rows at all is
 * `null` (the article did not exist under that title yet).
 */
export function weeklyAverages(daily: ReadonlyMap<string, number>, start: string, weeks: number): (number | null)[] {
  const out: (number | null)[] = [];
  for (let w = 0; w < weeks; w++) {
    let sum = 0;
    let days = 0;
    for (let d = 0; d < 7; d++) {
      const views = daily.get(addDays(start, w * 7 + d));
      if (views === undefined) continue;
      sum += views;
      days++;
    }
    out.push(days === 0 ? null : Math.round(sum / days));
  }
  return out;
}

/** The single busiest day between `start` and `end` inclusive (earliest wins ties). */
export function busiestDay(
  daily: ReadonlyMap<string, number>,
  start: string,
  end: string,
): { date: string; views: number } | null {
  let best: { date: string; views: number } | null = null;
  for (const [date, views] of [...daily].sort(([a], [b]) => a.localeCompare(b))) {
    if (date < start || date > end) continue;
    if (!best || views > best.views) best = { date, views };
  }
  return best;
}
