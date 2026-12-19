import { aboveChance, grade } from "@purrhaps/play/grade";
import { countLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export { ROUNDS as count } from "./content";
import { type Puzzle, ROUNDS as count, type Round } from "./content";
export type { Puzzle, Round };

/**
 * The chance line: picking one of four at random gets 3 or fewer of 6 right 96% of the time. That many
 * is Knocked off; the score rescales the rounds above it (4 right is Cleared, 5 Good, 6 Purrfect).
 */
export const CHANCE_AT = 3;
/** Points needed to clear the puzzle. */
export const WIN_AT = CHANCE_AT + 1;
/** Share marks: a paw for each misfit caught. */
export const MARKS = { caught: PAW, missed: SHARE_EMOJI.miss } as const;

export function marks(puzzle: Puzzle, picks: readonly string[]) {
  const rounds = puzzle.rounds;
  if (picks.length > count || picks.some((pick, i) => typeof pick !== "string" || !rounds[i]!.choices.includes(pick))) {
    throw new Error("Invalid saved picks.");
  }
  return picks.map((pick, i) => pick === rounds[i]!.odd);
}

export interface State {
  picks: string[];
  /** Whether the latest pick's answer is showing. */
  revealed: boolean;
}

export function restoreState(puzzle: Puzzle, saved: unknown): State {
  if (saved === null || saved === undefined) return { picks: [], revealed: false };
  const { picks, revealed } = saved as Partial<State>;
  if (!Array.isArray(picks) || typeof revealed !== "boolean"
    || (revealed && !picks.length) || (!revealed && picks.length >= count)) {
    throw new Error("Invalid saved round.");
  }
  marks(puzzle, picks);
  return { picks: [...picks], revealed };
}

export interface Summary {
  points: number;
  outcome: "won" | "lost";
  /** Rounds played. */
  tries: number;
  scoreLabel: string;
  /** 0..100. */
  score: number;
  perfect: boolean;
  /** Spoiler-free: one mark per round. */
  shareBody: string;
}

export function summarize(puzzle: Puzzle, picks: readonly string[]): Summary {
  if (picks.length !== count) throw new Error("The game is not finished.");
  const results = marks(puzzle, picks);
  const points = results.filter(Boolean).length;
  return {
    points,
    ...grade({ score: aboveChance(points, CHANCE_AT, count), perfect: points === count }),
    tries: count,
    scoreLabel: countLabel(points, count, "misfits"),
    shareBody: results.map((ok) => (ok ? MARKS.caught : MARKS.missed)).join(""),
  };
}

export interface ReviewRow extends Round {
  pick: string;
  caught: boolean;
}

/** Every played round with the player's pick, for the results review. */
export function review(puzzle: Puzzle, picks: readonly string[]): ReviewRow[] {
  const results = marks(puzzle, picks);
  return puzzle.rounds.slice(0, picks.length).map((round, i) => ({ ...round, pick: picks[i]!, caught: results[i]! }));
}
