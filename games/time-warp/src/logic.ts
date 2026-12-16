import { pairs } from "@purrhaps/play/pairs";
import { seededShuffle } from "@purrhaps/play/shuffle";
import { SHARE_EMOJI } from "@purrhaps/theme";

// US theatrical (wide) openings and television debuts; other releases specify their market.
const eras = [
  [
    ["1993-06-11", "Jurassic Park opens in the US"],
    ["1994-09-22", "Friends premieres on NBC"],
    ["1995-11-22", "Toy Story opens in the US"],
    ["1997-12-19", "Titanic opens in the US"],
    ["1999-03-31", "The Matrix opens in the US"],
  ],
  [
    ["2001-05-18", "Shrek opens in the US"],
    ["2003-05-30", "Finding Nemo opens in the US"],
    ["2004-02-04", "Facebook launches at Harvard"],
    ["2005-04-23", "First YouTube video uploaded"],
    ["2007-06-29", "First iPhone goes on sale in the US"],
  ],
  [
    ["2010-07-16", "Inception opens in the US"],
    ["2010-10-06", "Instagram launches on iOS"],
    ["2011-04-17", "Game of Thrones debuts on HBO"],
    ["2011-11-18", "Minecraft 1.0 releases"],
    ["2012-05-04", "The Avengers opens in the US"],
  ],
  [
    ["2013-11-27", "Frozen opens in the US"],
    ["2016-07-15", "Stranger Things debuts on Netflix"],
    ["2018-02-16", "Black Panther opens in the US"],
    ["2021-09-17", "Squid Game debuts on Netflix"],
    ["2023-07-21", "Barbie opens in the US"],
  ],
] as const;

export const SIZE = 8;
export const TOTAL_PAIRS = SIZE * (SIZE - 1) / 2;
/** Pairs needed to beat Mewtex. A random shuffle averages 14. */
export const PASS_PAIRS = 20;

export interface Milestone {
  label: string;
  /** Display date, e.g. "Nov 22, 1995". */
  value: string;
  /** ISO date, e.g. "1995-11-22". */
  date: string;
}

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`));
}

export function timeline(seed: number): { title: string; entries: Milestone[] } {
  const entries = eras.flatMap((era, i) => {
    // Keep a close pair in every timeline.
    const pool: readonly (readonly [string, string])[] = era;
    const pair = i === 2 ? pool.slice(seed % 4, seed % 4 + 2)
      : seededShuffle(pool, seed * 4 + i).slice(0, 2).sort();
    return pair.map(([date, label]) => ({ label, value: formatDate(date), date }));
  });
  return { title: "Earliest to latest", entries };
}

export type Mark = keyof typeof SHARE_EMOJI;

/** Marks per slot of the player's order: spot on, one slot off, or further. */
export function marks(order: readonly number[]): Mark[] {
  return order.map((id, slot) => {
    const off = Math.abs(id - slot);
    return off === 0 ? "hit" : off === 1 ? "near" : "miss";
  });
}

type Shown = Readonly<{ label: string; value: string }>;

export function scoreOrder(order: readonly number[]) {
  const correct = pairs([...order]);
  return {
    pairs: correct,
    score: Math.round(correct / TOTAL_PAIRS * 100),
    perfect: correct === TOTAL_PAIRS,
    outcome: correct >= PASS_PAIRS ? "won" as const : "lost" as const,
    scoreLabel: `${correct}/${TOTAL_PAIRS} pairs in purrfect order`,
  };
}

/** Spoiler-free: one square per slot, in the player's order. */
export function shareBody(order: readonly number[]) {
  return `🕰️ ${marks(order).map((m) => SHARE_EMOJI[m]).join("")} 🐾`;
}

/** Everything the host needs from a locked-in order. */
export function orderResult(order: readonly number[]) {
  const { outcome, scoreLabel, score, perfect } = scoreOrder(order);
  return { outcome, scoreLabel, score, perfect, shareBody: shareBody(order) };
}

export interface ReviewRow {
  /** 1-based slot in the list being shown. */
  slot: number;
  label: string;
  value: string;
  mark: Mark;
  /** 1-based slot in the other order: where it belongs, or where the player put it. */
  other: number;
}

/** The player's order, each row pointing at the slot it belongs in. */
export function yourOrder(order: readonly number[], entries: readonly Shown[]): ReviewRow[] {
  const m = marks(order);
  return order.map((id, i) => ({ slot: i + 1, ...pick(entries, id), mark: m[i]!, other: id + 1 }));
}

/** The real timeline, each row pointing at the slot the player put it in. */
export function trueOrder(order: readonly number[], entries: readonly Shown[]): ReviewRow[] {
  const m = marks(order);
  return entries.map((_, id) => {
    const placed = order.indexOf(id);
    return { slot: id + 1, ...pick(entries, id), mark: m[placed]!, other: placed + 1 };
  });
}

function pick(entries: readonly Shown[], id: number) {
  const { label, value } = entries[id]!;
  return { label, value };
}
