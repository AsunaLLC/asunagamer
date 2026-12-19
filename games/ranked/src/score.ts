/** Scoring, review rows and share text for a ranked list. DOM-free. */
import { scoreOnlyLabel } from "@purrhaps/play/labels";
import { grade, type Graded } from "@purrhaps/play/grade";
import { type Entry, outOfPlace, pairs } from "@purrhaps/play/pairs";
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

/** Submissions allowed. */
export const TRIES = 3;
/** Score for sorting it all on submission 1, 2 or 3. */
export const SOLVED_SCORES = [100, 85, 70] as const;
/**
 * Out of submissions with the last order one move from right still clears it. A player who
 * knows nothing but keeps the marked rows ends there about 3% of the time (and sorts it all
 * by the third submission about 7%); a blind shuffle each time, well under 1%.
 */
export const NEARLY_SCORE = 40;

export interface Outcome {
  outcome: Graded["outcome"];
  pairs: number;
  total: number;
  /** Entries in exactly the right spot in the last order. */
  exact: number;
  /** Entries out of place in the last order: the fewest you'd have to move to fix it. */
  misplaced: number;
  /** Submissions used. */
  used: number;
  /** 0..100. */
  score: number;
  perfect: boolean;
  scoreLabel: string;
  shareBody: string;
}

const solved = (order: readonly number[]) => order.every((id, i) => id === i);

/**
 * Score a run of submissions. Sorting it all scores 100, 85 or 70 on the first,
 * second or third submission; out of submissions, a last order one move from
 * right scores 40 (Cleared), anything else 0 (Knocked off).
 */
export function outcomeOf(guesses: readonly (readonly number[])[]): Outcome {
  const order = guesses.at(-1);
  if (!order) throw new Error("no submissions");
  const total = totalPairs(order.length);
  const misplaced = outOfPlace(order);
  const at = guesses.findIndex(solved);
  const raw = at >= 0 ? SOLVED_SCORES[at] ?? 0 : misplaced <= 1 ? NEARLY_SCORE : 0;
  const graded = grade({ score: raw, perfect: at === 0 });
  const { outcome, score, perfect } = graded;
  const line = perfect ? "😻 Purrfect shelf" : outcome === "won" ? "😼 Shelf saved" : "🙀 Knocked off the shelf";
  // One row of squares per submission, right place or not: never names, values or counts.
  const rows = guesses.map((g) => g.map((id, i) => SHARE_EMOJI[id === i ? "hit" : "miss"]).join(""));
  return {
    ...graded,
    pairs: pairs([...order]),
    total,
    exact: order.filter((id, i) => id === i).length,
    misplaced,
    used: guesses.length,
    scoreLabel: scoreOnlyLabel(score),
    shareBody: `${rows.join("\n")}\n${line}`,
  };
}
