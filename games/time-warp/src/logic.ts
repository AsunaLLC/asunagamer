import { grade, type Graded } from "@purrhaps/play/grade";
import { countLabel, scoreOnlyLabel } from "@purrhaps/play/labels";
import { outOfPlace } from "@purrhaps/play/pairs";
import { SHARE_EMOJI } from "@purrhaps/theme";
import type { Puzzle } from "./content";

import { SIZE } from "./content";

export { SIZE };

/** Submissions allowed: a wrong first one shows which way each misplaced row belongs. */
export const TRIES = 2;
/**
 * Sorted on the second submission: the score depends on how close the first order was
 * (1, 2, or 3 or more out of place). Sorting it on the first scores 100.
 */
export const SECOND_TRY_SCORES = [85, 70, 50] as const;
/** The lowest score for sorting it: on the second submission after a first order far off. */
export const PASS_SCORE = SECOND_TRY_SCORES[2];
/**
 * Still wrong after both submissions, but this many milestones in the right spot (in practice
 * 6 of 8: two swapped) still clears it. A deliberate exception to the ladder's chance line; see
 * ladder.test.ts.
 */
export const NEAR_MISS_RIGHT = 6;
/** What that near miss scores: Cleared. */
export const NEAR_MISS_SCORE = 30;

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

/** The puzzle as the player sees it: the milestones in true order, with display dates. */
export function timeline(puzzle: Puzzle): { title: string; entries: Milestone[] } {
  return {
    title: "Earliest to latest",
    entries: puzzle.entries.map(({ label, date }) => ({ label, value: formatDate(date), date })),
  };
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

const sorted = (order: readonly number[]) => order.every((id, i) => id === i);

/** Milestones in exactly the right spot. */
export function rightSpots(order: readonly number[]): number {
  return order.filter((id, i) => id === i).length;
}

/**
 * Score a run of submissions. Sorted on the first: 100 (Purrfect). Sorted on the second:
 * 85, 70 or 50 by how many rows the first order had out of place (1, 2, 3 or more).
 * Still wrong after both: 30 (Cleared) with NEAR_MISS_RIGHT or more in the right spot,
 * else 0 (Knocked off). Only one submission (a board saved by the old one-try game) counts
 * as out of submissions with no near-miss credit, so those results don't change.
 * Unsolved results say how close they got ("6/8 in the right spot") instead of a score.
 */
export function outcomeOf(guesses: readonly (readonly number[])[]) {
  const first = guesses[0];
  const last = guesses.at(-1);
  if (!first || !last) throw new Error("no submissions");
  const at = guesses.findIndex(sorted);
  const firstMisplaced = outOfPlace(first);
  const right = rightSpots(last);
  const nearMiss = at < 0 && guesses.length >= TRIES && right >= NEAR_MISS_RIGHT;
  const raw = at === 0 ? 100
    : at === 1 ? SECOND_TRY_SCORES[Math.min(firstMisplaced, 3) - 1]!
    : nearMiss ? NEAR_MISS_SCORE : 0;
  const graded: Graded = grade({ score: raw, perfect: at === 0 });
  return {
    ...graded,
    used: guesses.length,
    firstMisplaced,
    right,
    solved: at >= 0,
    scoreLabel: at >= 0 ? scoreOnlyLabel(graded.score) : countLabel(right, SIZE, "in the right spot"),
    shareBody: shareBody(guesses, graded, at >= 0),
  };
}

/** Spoiler-free: one row of squares per submission, then the verdict. */
export function shareBody(
  guesses: readonly (readonly number[])[],
  { outcome, perfect }: Pick<Graded, "outcome" | "perfect">,
  solved = outcome === "won",
) {
  const rows = guesses.map((g) => marks(g).map((m) => SHARE_EMOJI[m]).join(""));
  const line = perfect ? "😻 Purrfect timeline" : solved ? "😼 Timeline fixed" : outcome === "won" ? "😿 So close" : "🙀 Lost in time";
  return `🕰️ Time Warp\n${rows.join("\n")}\n${line} 🐾`;
}

/** Everything the host needs from a finished board. */
export function orderResult(guesses: readonly (readonly number[])[]) {
  const r = outcomeOf(guesses);
  return { ...grade(r), scoreLabel: r.scoreLabel, shareBody: r.shareBody };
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
