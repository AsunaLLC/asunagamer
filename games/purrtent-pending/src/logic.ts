/** Pure rules for Purrtent Pending. */
import { type DrawingId, isDrawingId } from "./ids";

export const DRAWING_COUNT = 5;
export const CLAIM_COUNT = 5;
export type Status = "playing" | "won" | "lost";

export interface Drawing {
  image: DrawingId;
  answer: string;
  patent: string;
  year: number;
  title: string;
  inventors: string;
  figure: string;
  note: string;
  question: string;
  /** Observations from the patent, available before spending any paws. */
  evidence: string[];
  claims: string[];
  correct: number;
}

export interface Puzzle {
  drawings: Drawing[];
  source: string;
}

export interface State {
  version: 2;
  /** Claim indexes, replayed in order; a correct claim opens the next case. */
  picks: number[];
  /** Number of successful cases whose explanation has been dismissed. */
  advanced: number;
  selected: number | null;
}

const isText = (s: unknown, max = 240): s is string =>
  typeof s === "string" && s.trim() === s && s.length > 0 && s.length <= max && !/[\r\n]/.test(s);
const isClaim = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < CLAIM_COUNT;

function isDrawing(d: unknown): d is Drawing {
  if (typeof d !== "object" || d === null) return false;
  const x = d as Record<string, unknown>;
  return (
    isDrawingId(x.image) &&
    isText(x.answer, 32) &&
    typeof x.patent === "string" &&
    /^[1-9]\d{0,2}(,\d{3}){1,2}$/.test(x.patent) &&
    Number.isInteger(x.year) && (x.year as number) >= 1790 && (x.year as number) <= 2100 &&
    isText(x.title, 160) && isText(x.inventors, 160) && isText(x.figure, 32) &&
    isText(x.note) && isText(x.question, 160) &&
    Array.isArray(x.evidence) && x.evidence.length === 2 && x.evidence.every((s) => isText(s)) &&
    Array.isArray(x.claims) && x.claims.length === CLAIM_COUNT && x.claims.every((s) => isText(s, 120)) &&
    new Set(x.claims.map((s) => s.toLowerCase())).size === CLAIM_COUNT &&
    isClaim(x.correct)
  );
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const { drawings, source } = p as Record<string, unknown>;
  return Array.isArray(drawings) && drawings.length === DRAWING_COUNT && drawings.every(isDrawing) &&
    new Set(drawings.map((d) => d.image)).size === DRAWING_COUNT && isText(source);
}

export function progressOf(state: State, puzzle: Puzzle, maxTries: number) {
  const rounds: number[][] = puzzle.drawings.map(() => []);
  let found = 0;
  for (const pick of state.picks) {
    const drawing = puzzle.drawings[found];
    if (!drawing) break;
    rounds[found]!.push(pick);
    if (pick === drawing.correct) found++;
  }
  const used = state.picks.length;
  const status: Status = found === DRAWING_COUNT ? "won" : used >= maxTries ? "lost" : "playing";
  return { rounds, found, current: Math.min(found, DRAWING_COUNT - 1), used, left: Math.max(0, maxTries - used), status };
}

export function isRevealing(state: State, puzzle: Puzzle, maxTries: number): boolean {
  return state.advanced < progressOf(state, puzzle, maxTries).found;
}

/** Repeated claims, invalid indexes and moves during an explanation cost nothing. */
export function fileClaim(state: State, puzzle: Puzzle, maxTries: number, pick: number): State {
  const p = progressOf(state, puzzle, maxTries);
  if (p.status !== "playing" || isRevealing(state, puzzle, maxTries) ||
      !isClaim(pick) || p.rounds[p.current]!.includes(pick)) return state;
  return { ...state, picks: [...state.picks, pick], selected: null };
}

export function resultOf(state: State, puzzle: Puzzle, maxTries: number) {
  const p = progressOf(state, puzzle, maxTries);
  if (p.status === "playing") return null;
  const won = p.status === "won";
  const misses = p.used - p.found;
  return {
    outcome: p.status,
    tries: p.used,
    score: won ? Math.round(100 - (60 * misses) / Math.max(1, maxTries - DRAWING_COUNT)) : Math.round(30 * p.found / DRAWING_COUNT),
    perfect: won && misses === 0,
    scoreLabel: `${p.found}/${DRAWING_COUNT} cases · ${p.used} filings${won && misses === 0 ? " · Purrfect examiner" : ""}`,
    shareBody: shareBody(state, puzzle, maxTries),
  };
}

/** One spoiler-free row per case attempted, never an invention or claim. */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const p = progressOf(state, puzzle, maxTries);
  const rows = p.rounds.filter((r) => r.length).map((r, i) =>
    r.map((pick) => pick === puzzle.drawings[i]!.correct ? "🟪" : "⬛").join(""));
  return [...rows, p.status === "won" ? "😾" : "😼"].join("\n");
}

/** Old matching-game saves cannot be interpreted as examination answers. */
export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  let state: State = { version: 2, picks: [], advanced: 0, selected: null };
  if (typeof saved !== "object" || saved === null) return state;
  const raw = saved as Record<string, unknown>;
  if (raw.version !== 2) return state;
  if (Array.isArray(raw.picks)) {
    for (const pick of raw.picks) {
      if (!isClaim(pick)) break;
      const next = fileClaim(state, puzzle, maxTries, pick);
      if (next === state) break;
      state = { ...next, advanced: progressOf(next, puzzle, maxTries).found };
    }
  }
  const p = progressOf(state, puzzle, maxTries);
  const advanced = Number.isInteger(raw.advanced) ? raw.advanced as number : 0;
  state.advanced = Math.max(0, p.found - 1, Math.min(advanced, p.found));
  if (p.status === "playing" && !isRevealing(state, puzzle, maxTries) &&
      isClaim(raw.selected) && !p.rounds[p.current]!.includes(raw.selected)) state.selected = raw.selected;
  return state;
}
