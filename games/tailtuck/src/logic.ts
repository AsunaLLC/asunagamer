/** Pure rules for Tailtuck. No DOM here, so it is easy to test and simulate. */
import { aboveChance, grade } from "@purrhaps/play/grade";
import { countLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import { HIDDEN_COUNT, hiddenSpans, MAX_LEN, MIN_LEN, type Puzzle } from "./content";
import { crossesGap, type Letters, lettersOf, overlaps, type Span } from "./text";

export type { Puzzle };
export type Status = "playing" | "won" | "lost";

/** Every run of letters the player checked, in order. Finds and misses are derived from the puzzle. */
export interface State {
  checks: [number, number][];
}

/** Wrong checks allowed: the fourth miss ends the hunt. */
export const LIVES = 4;
/**
 * Finds needed to clear it. Random runs never find a word (see ladder.test.ts), so the chance line is 0
 * finds and any find clears it; 4 finds is Good.
 */
export const CLEAR = 1;
/** The theme's name shows once this many words are found. */
export const THEME_AT = 3;
/** Every check spends a find or a life, so a hunt has at most this many: 5 finds + 4 misses, or 6 finds + 3 misses. */
export const MAX_CHECKS = HIDDEN_COUNT + LIVES - 1;

export interface Board {
  letters: Letters;
  /** The six words in story order, with where they sit. */
  hidden: { word: string; span: Span }[];
}

export function boardOf(puzzle: Puzzle): Board {
  return { letters: lettersOf(puzzle.story), hidden: hiddenSpans(puzzle) };
}

export interface CheckOutcome {
  span: Span;
  text: string;
  /** Index into `board.hidden` when the check found a word, else null. */
  found: number | null;
}

export function outcomes(state: State, board: Board): CheckOutcome[] {
  return state.checks.map(([start, end]) => {
    const found = board.hidden.findIndex((h) => h.span[0] === start && h.span[1] === end);
    return { span: [start, end], text: board.letters.chars.slice(start, end), found: found >= 0 ? found : null };
  });
}

export const foundSet = (state: State, board: Board) =>
  new Set(outcomes(state, board).flatMap((o) => (o.found === null ? [] : [o.found])));
export const missCount = (state: State, board: Board) => outcomes(state, board).filter((o) => o.found === null).length;
export const livesLeft = (state: State, board: Board) => Math.max(0, LIVES - missCount(state, board));

export function statusOf(state: State, board: Board): Status {
  const found = foundSet(state, board).size;
  if (found === HIDDEN_COUNT || missCount(state, board) >= LIVES) return grade({ score: scoreOf(found) }).outcome;
  return "playing";
}

export const themeShown = (state: State, board: Board) =>
  foundSet(state, board).size >= THEME_AT || statusOf(state, board) !== "playing";

export type Refusal = "short" | "long" | "same-word" | "found" | "repeat" | "over";

/**
 * Why a run of letters can't be checked, or null when it can. A refused check costs nothing:
 * the rules say hidden words are 4 to 8 letters and always cross a gap, so only real candidates cost a life.
 */
export function refusalOf(span: Span, state: State, board: Board): Refusal | null {
  const [start, end] = span;
  if (statusOf(state, board) !== "playing") return "over";
  if (end - start < MIN_LEN) return "short";
  if (end - start > MAX_LEN) return "long";
  if (!crossesGap(board.letters, span)) return "same-word";
  const found = foundSet(state, board);
  if ([...found].some((i) => overlaps(board.hidden[i]!.span, span))) return "found";
  if (state.checks.some(([s, e]) => s === start && e === end)) return "repeat";
  return null;
}

/** Plays a check (call only when `refusalOf` is null). Returns the new state; the old one is untouched. */
export function check(state: State, span: Span): State {
  return { checks: [...state.checks.map((c) => [c[0], c[1]] as [number, number]), [span[0], span[1]]] };
}

/** Saved state round-trips through the host's storage: keep only well-formed, legal checks. */
export function restoreState(saved: unknown, board: Board): State {
  let state: State = { checks: [] };
  const raw = typeof saved === "object" && saved !== null ? (saved as { checks?: unknown }).checks : undefined;
  if (!Array.isArray(raw)) return state;
  for (const c of raw) {
    if (!Array.isArray(c) || c.length !== 2 || !c.every((n) => Number.isInteger(n))) continue;
    const span: Span = [c[0] as number, c[1] as number];
    if (span[0] < 0 || span[1] > board.letters.chars.length) continue;
    if (refusalOf(span, state, board) !== null) continue;
    state = check(state, span);
  }
  return state;
}

/** 0..100 from the finds: 0 finds is the chance line (Knocked off), then 17, 33, 50, 67, 83, 100. */
export function scoreOf(found: number): number {
  return aboveChance(found, CLEAR - 1, HIDDEN_COUNT);
}

export function resultOf(state: State, board: Board): CompleteResult | null {
  const status = statusOf(state, board);
  if (status === "playing") return null;
  const found = foundSet(state, board).size;
  return {
    ...grade({ score: scoreOf(found), perfect: found === HIDDEN_COUNT }),
    tries: Math.max(1, Math.min(MAX_CHECKS, state.checks.length)),
    scoreLabel: countLabel(found, HIDDEN_COUNT, "found"),
    shareBody: shareBody(state, board),
  };
}

/** The order of finds and misses, as marks: spoiler-free (no words, no positions). */
export function shareBody(state: State, board: Board): string {
  const marks = outcomes(state, board)
    .map((o) => (o.found === null ? SHARE_EMOJI.miss : SHARE_EMOJI.hit))
    .join("");
  const found = foundSet(state, board).size;
  const line =
    found === HIDDEN_COUNT
      ? "Sniffed out every tucked word."
      : found >= CLEAR
        ? `${HIDDEN_COUNT - found} still tucked in Mewtex's story.`
        : "Mewtex kept the story's secrets.";
  return `${PAW} ${line}\n${marks}`;
}
