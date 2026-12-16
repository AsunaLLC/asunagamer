/** Pure rules for Purrtent Pending. No DOM here, so it is easy to test. */
import { PAW } from "@purrhaps/theme";
import { type DrawingId, isDrawingId } from "./ids";

export const DRAWING_COUNT = 5;
export const MIN_DECOYS = 2;
export const MAX_DECOYS = 4;
const MAX_LABEL_LENGTH = 32;
const MAX_TEXT_LENGTH = 160;
const LETTERS = "ABCDE";

export type Status = "playing" | "won" | "lost";

/** One drawing sheet and the facts printed on its patent. */
export interface Drawing {
  /** Which bundled drawing sheet to show. */
  image: DrawingId;
  /** What players pick: a plain description, never a brand name. */
  answer: string;
  /** US patent number as printed, e.g. "528,671". */
  patent: string;
  /** Year the patent was granted. */
  year: number;
  /** The title the patent was filed under. */
  title: string;
  inventors: string;
  /** Which figures of the sheet are shown. */
  figure: string;
  /** One line on what the drawing shows, backed by the patent text. */
  note: string;
}

export interface Puzzle {
  drawings: Drawing[];
  /** Inventions mixed into the cards that no drawing became. */
  decoys: string[];
  /** Where the drawings and facts come from, shown in the review. */
  source: string;
}

/** One invention per drawing, in drawing order. */
export type Filing = string[];
/** A filing being put together: null where no invention is picked yet. */
export type Draft = (string | null)[];

export interface State {
  filings: Filing[];
  /** Picks for the next filing, kept so a reload doesn't lose them. */
  draft?: Draft;
}

const norm = (s: string) => s.trim().toLowerCase();

function isText(s: unknown, max: number): s is string {
  return typeof s === "string" && s.trim() === s && s.length > 0 && s.length <= max && !/[\r\n]/.test(s);
}

export function letterOf(drawing: number): string {
  return LETTERS[drawing] ?? "?";
}

export function answersOf(puzzle: Puzzle): string[] {
  return puzzle.drawings.map((d) => d.answer);
}

/** Every invention card, in one fixed order for every player. */
export function cardsOf(puzzle: Puzzle): string[] {
  return [...answersOf(puzzle), ...puzzle.decoys].sort((a, b) => a.localeCompare(b, "en"));
}

function isDrawing(d: unknown): d is Drawing {
  if (typeof d !== "object" || d === null) return false;
  const x = d as Record<string, unknown>;
  return (
    isDrawingId(x.image) &&
    isText(x.answer, MAX_LABEL_LENGTH) &&
    typeof x.patent === "string" &&
    /^[1-9]\d{0,2}(,\d{3}){1,2}$/.test(x.patent) &&
    Number.isInteger(x.year) &&
    (x.year as number) >= 1790 &&
    (x.year as number) <= 2100 &&
    isText(x.title, MAX_TEXT_LENGTH) &&
    isText(x.inventors, MAX_TEXT_LENGTH) &&
    isText(x.figure, MAX_LABEL_LENGTH) &&
    isText(x.note, MAX_TEXT_LENGTH)
  );
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const { drawings, decoys, source } = p as Record<string, unknown>;
  if (!Array.isArray(drawings) || drawings.length !== DRAWING_COUNT || !drawings.every(isDrawing)) return false;
  if (new Set(drawings.map((d) => d.image)).size !== DRAWING_COUNT) return false;
  if (!Array.isArray(decoys) || decoys.length < MIN_DECOYS || decoys.length > MAX_DECOYS) return false;
  if (!decoys.every((s) => isText(s, MAX_LABEL_LENGTH)) || !isText(source, MAX_TEXT_LENGTH)) return false;
  const all = [...drawings.map((d) => d.answer), ...decoys].map(norm);
  return new Set(all).size === all.length;
}

/** Five different cards from today's set. */
export function isValidFiling(filing: unknown, puzzle: Puzzle): filing is Filing {
  const cards = cardsOf(puzzle);
  return (
    Array.isArray(filing) &&
    filing.length === DRAWING_COUNT &&
    filing.every((l) => typeof l === "string" && cards.includes(l)) &&
    new Set(filing).size === DRAWING_COUNT
  );
}

/** The only feedback a filing gets: how many drawings it matched, not which. */
export function matchCount(filing: readonly (string | null)[], answers: readonly string[]): number {
  return filing.reduce((n, label, i) => n + (label !== null && label === answers[i] ? 1 : 0), 0);
}

export function countsOf(state: State, puzzle: Puzzle): number[] {
  const answers = answersOf(puzzle);
  return state.filings.map((f) => matchCount(f, answers));
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (countsOf(state, puzzle).includes(DRAWING_COUNT)) return "won";
  return state.filings.length >= maxTries ? "lost" : "playing";
}

/** A new filing starts from the last one, so players change only what they doubt. */
export function startingDraft(state: State): Draft {
  const last = state.filings[state.filings.length - 1];
  return last ? [...last] : Array<string | null>(DRAWING_COUNT).fill(null);
}

/**
 * Put `label` on `drawing`. A card sits on one drawing at a time, so it moves
 * off any other drawing. Picking the card a drawing already has clears it.
 */
export function assign(draft: Draft, drawing: number, label: string): Draft {
  if (draft[drawing] === label) return draft.map((l, i) => (i === drawing ? null : l));
  return draft.map((l, i) => (i === drawing ? label : l === label ? null : l));
}

/** Take `label` off whichever drawing has it. */
export function unassign(draft: Draft, label: string): Draft {
  return draft.map((l) => (l === label ? null : l));
}

export function isComplete(draft: Draft): draft is Filing {
  return draft.length === DRAWING_COUNT && draft.every((l) => l !== null);
}

/** The draft repeats an earlier filing exactly, so filing it would teach nothing. */
export function isRepeat(draft: Draft, state: State): boolean {
  return state.filings.some((f) => f.every((l, i) => l === draft[i]));
}

/** Attempts model: fewer filings score higher; a miss keeps partial credit. */
export function scoreOf(status: Status, filings: number, maxTries: number, best: number): number {
  if (status === "won") {
    if (filings <= 1) return 100;
    return Math.round(100 - (60 * (filings - 1)) / Math.max(1, maxTries - 1));
  }
  return Math.round((30 * best) / DRAWING_COUNT);
}

export interface Result {
  outcome: "won" | "lost";
  tries: number;
  score: number;
  perfect: boolean;
  scoreLabel: string;
  shareBody: string;
}

/**
 * Spoiler-free and emoji-only (the host only forwards known share formats):
 * one row per filing whose bar fills with the count, not with positions,
 * then the paws left over, or Mewtex's grin on a loss.
 */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const rows = countsOf(state, puzzle).map((c) => `📜${"🟪".repeat(c)}${"⬛".repeat(DRAWING_COUNT - c)}`);
  const left = maxTries - state.filings.length;
  const won = statusOf(state, puzzle, maxTries) === "won";
  const tail = !won ? "😼" : left > 0 ? PAW.repeat(left) : "🙀";
  return [...rows, tail].join("\n");
}

/** The finished game's result, or null while still playing. */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): Result | null {
  const status = statusOf(state, puzzle, maxTries);
  if (status === "playing") return null;
  const tries = state.filings.length;
  const best = Math.max(0, ...countsOf(state, puzzle));
  const won = status === "won";
  return {
    outcome: status,
    tries,
    score: scoreOf(status, tries, maxTries, best),
    perfect: won && tries === 1,
    scoreLabel: won
      ? `${tries}/${maxTries} filings · ${tries === 1 ? "Purrfect claim" : "Claim approved"}`
      : `Claim rejected · best ${best}/${DRAWING_COUNT} matched`,
    shareBody: shareBody(state, puzzle, maxTries),
  };
}

function isValidDraft(draft: unknown, puzzle: Puzzle): draft is Draft {
  if (!Array.isArray(draft) || draft.length !== DRAWING_COUNT) return false;
  const cards = cardsOf(puzzle);
  const picked = draft.filter((l) => l !== null);
  return picked.every((l) => typeof l === "string" && cards.includes(l)) && new Set(picked).size === picked.length;
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const { filings, draft } = (typeof saved === "object" && saved !== null ? saved : {}) as Record<string, unknown>;
  const state: State = { filings: [] };
  if (Array.isArray(filings)) {
    for (const f of filings as unknown[]) {
      if (statusOf(state, puzzle, maxTries) !== "playing") break;
      if (isValidFiling(f, puzzle)) state.filings.push([...f]);
    }
  }
  if (statusOf(state, puzzle, maxTries) === "playing") {
    state.draft = isValidDraft(draft, puzzle) ? [...draft] : startingDraft(state);
  }
  return state;
}
