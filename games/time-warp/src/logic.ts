import { grade } from "@purrhaps/play/grade";
import { scoreOnlyLabel } from "@purrhaps/play/labels";
import { OUT_OF_PLACE_PASS, outOfPlace, outOfPlaceScore } from "@purrhaps/play/pairs";
import { SHARE_EMOJI } from "@purrhaps/theme";
import type { Puzzle } from "./content";

export { SIZE } from "./content";
import { SIZE } from "./content";
/** Clear it with this many milestones or fewer out of place: the chance line (2% of random shuffles manage it). */
export const PASS_OUT_OF_PLACE = OUT_OF_PLACE_PASS;
/** The same pass line as players see it: the score it earns. */
export const PASS_SCORE = outOfPlaceScore(PASS_OUT_OF_PLACE);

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

/**
 * Scored internally by how many milestones you'd have to move to fix the order;
 * players only see the 0..100 score ("Score 80"), where closer is higher.
 */
export function scoreOrder(order: readonly number[]) {
  const misplaced = outOfPlace(order);
  const graded = grade({ score: misplaced <= PASS_OUT_OF_PLACE ? outOfPlaceScore(misplaced) : 0, perfect: misplaced === 0 });
  return {
    misplaced,
    ...graded,
    scoreLabel: scoreOnlyLabel(graded.score),
  };
}

/** Spoiler-free: one square per slot, in the player's order. */
export function shareBody(order: readonly number[]) {
  return `🕰️ ${marks(order).map((m) => SHARE_EMOJI[m]).join("")} 🐾`;
}

/** Everything the host needs from a locked-in order. */
export function orderResult(order: readonly number[]) {
  const r = scoreOrder(order);
  return { ...grade(r), scoreLabel: r.scoreLabel, shareBody: shareBody(order) };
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
