/** Scoring, review rows and share text for a ranked list. DOM-free. */
import { scoreOnlyLabel } from "@purrhaps/play/labels";
import { grade, type Graded } from "@purrhaps/play/grade";
import { type Entry, outOfPlace, outOfPlaceScore, pairs } from "@purrhaps/play/pairs";
import { SHARE_EMOJI } from "@purrhaps/theme";

export type Mark = keyof typeof SHARE_EMOJI;

/** An entry in answer order. `size` (0..1] draws its bar in the review. */
export interface Ranked extends Entry { size?: number }

export interface ReviewRow {
  rank: number;
  yours: { label: string; value: string; mark: Mark; off: number };
  answer: { label: string; value: string; size?: number };
}

export function totalPairs(size: number) {
  return size * (size - 1) / 2;
}

/** `order[i]` is the answer rank of the entry the player put at position `i`. */
export function marks(order: readonly number[]): Mark[] {
  return order.map((id, i) => id === i ? "hit" : Math.abs(id - i) === 1 ? "near" : "miss");
}

/** Your ranking beside the answer, row by row. */
export function reviewRows(order: readonly number[], entries: readonly Ranked[]): ReviewRow[] {
  const spots = marks(order);
  return order.map((id, i) => {
    const pick = entries[id]!;
    const answer = entries[i]!;
    return {
      rank: i + 1,
      yours: { label: pick.label, value: pick.value, mark: spots[i]!, off: id - i },
      answer: { label: answer.label, value: answer.value, size: answer.size },
    };
  });
}

export interface Outcome {
  outcome: Graded["outcome"];
  pairs: number;
  total: number;
  /** Entries in exactly the right spot. */
  exact: number;
  /** Entries out of place: the fewest you'd have to move to fix the order. */
  misplaced: number;
  /** 0..100, from `misplaced`. */
  score: number;
  perfect: boolean;
  scoreLabel: string;
  shareBody: string;
}

/**
 * Score a locked-in order by how many entries are out of place (the fewest
 * you'd have to move to fix it), shown to the player only as a 0..100 score.
 * Clearing it takes `pass` or fewer out of place (the chance line); more scores 0, Knocked off.
 */
export function outcomeOf(order: readonly number[], pass: number): Outcome {
  const total = totalPairs(order.length);
  const got = pairs([...order]);
  const misplaced = outOfPlace(order);
  const spots = marks(order);
  const exact = spots.filter((m) => m === "hit").length;
  const graded = grade({ score: misplaced <= pass ? outOfPlaceScore(misplaced) : 0, perfect: misplaced === 0 });
  const { outcome, score, perfect } = graded;
  const line = perfect ? "😻 Purrfect shelf" : outcome === "won" ? "😼 Shelf saved" : "🙀 Knocked off the shelf";
  return {
    ...graded,
    pairs: got,
    total,
    exact,
    misplaced,
    scoreLabel: scoreOnlyLabel(score),
    // Squares per spot, never names, so the share text gives nothing away.
    // The host header already carries the score, so the card adds no counts.
    shareBody: `${spots.map((m) => SHARE_EMOJI[m]).join("")}\n${line}`,
  };
}
