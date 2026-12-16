import { countLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export { ROUNDS as count } from "./content";
import { type Puzzle, ROUNDS as count, type Round } from "./content";
export type { Puzzle, Round };

/** Points needed to win. */
export const WIN_AT = 4;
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
    outcome: points >= WIN_AT ? "won" : "lost",
    tries: count,
    scoreLabel: countLabel(points, count, "misfits"),
    score: Math.round((points / count) * 100),
    perfect: points === count,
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
