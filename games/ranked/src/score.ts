/** Scoring, review rows and share text for a ranked list. DOM-free. */
import { outOfPlaceLabel } from "@purrhaps/play/labels";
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
  outcome: "won" | "lost";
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
 * Score a locked-in order by how many entries are out of place: the fewest
 * you'd have to move to fix it. Beating Mewtex takes `pass` or fewer.
 */
export function outcomeOf(order: readonly number[], pass: number): Outcome {
  const total = totalPairs(order.length);
  const got = pairs([...order]);
  const misplaced = outOfPlace(order);
  const spots = marks(order);
  const exact = spots.filter((m) => m === "hit").length;
  const perfect = misplaced === 0;
  const outcome = misplaced <= pass ? "won" : "lost";
  const face = perfect ? "😻" : outcome === "won" ? "😼" : "🙀";
  return {
    outcome,
    pairs: got,
    total,
    exact,
    misplaced,
    score: outOfPlaceScore(misplaced),
    perfect,
    scoreLabel: outOfPlaceLabel(misplaced),
    // Squares per spot, never names, so the share text gives nothing away.
    // The host header already carries scoreLabel, so the card adds the spot count.
    shareBody: `${spots.map((m) => SHARE_EMOJI[m]).join("")}\n${face} ${exact}/${order.length} in the right spot`,
  };
}
