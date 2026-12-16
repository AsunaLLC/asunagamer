/** Pure rules for Common Thread. No DOM here, so it is easy to test. */
import { SHARE_EMOJI } from "@purrhaps/theme";

export type Status = "playing" | "won" | "lost";

export interface Puzzle {
  /** Four clue words. The first three show at the start; the fourth is the first hint. */
  clues: string[];
  /** The hidden word. */
  answer: string;
  /** Other spellings to accept, e.g. a plural. */
  accept?: string[];
  /** The phrase each clue makes with the answer, revealed at the end. Same order as clues. */
  links: string[];
}

export interface State {
  guesses: string[];
}

export const CLUE_COUNT = 4;
export const START_CLUES = 3;

/** Lowercase letters only: "Fire!" → "fire". */
export function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, "");
}

const WORD = /^[A-Za-z][A-Za-z '-]{0,23}$/;

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const q = p as Puzzle;
  const words = (xs: unknown, n: number) => Array.isArray(xs) && xs.length === n && xs.every((x) => typeof x === "string" && WORD.test(x));
  if (!words(q.clues, CLUE_COUNT) || !words(q.links, CLUE_COUNT)) return false;
  if (typeof q.answer !== "string" || !/^[a-z]{2,15}$/.test(normalize(q.answer)) || !WORD.test(q.answer)) return false;
  if (q.accept !== undefined && (!Array.isArray(q.accept) || !q.accept.every((a) => typeof a === "string" && normalize(a).length > 0))) {
    return false;
  }
  // Each link must actually contain its clue and the answer.
  return q.links.every((link, i) => {
    const l = normalize(link);
    return l.includes(normalize(q.clues[i]!)) && l.includes(normalize(q.answer));
  });
}

export function isCorrect(guess: string, puzzle: Puzzle): boolean {
  const g = normalize(guess);
  return [puzzle.answer, ...(puzzle.accept ?? [])].some((a) => normalize(a) === g);
}

export function misses(state: State, puzzle: Puzzle): number {
  return state.guesses.filter((g) => !isCorrect(g, puzzle)).length;
}

export interface Hints {
  clues: string[];
  /** Answer length, after two misses. */
  length: number | null;
  /** First letter, after three misses. */
  first: string | null;
}

/** What the player can see after `missCount` wrong guesses. */
export function hints(puzzle: Puzzle, missCount: number): Hints {
  const answer = normalize(puzzle.answer);
  return {
    clues: puzzle.clues.slice(0, missCount >= 1 ? CLUE_COUNT : START_CLUES),
    length: missCount >= 2 ? answer.length : null,
    first: missCount >= 3 ? answer[0]!.toUpperCase() : null,
  };
}

/**
 * Split a link around the answer, for the results review: ("ceasefire", "CEASE", "FIRE") → ["cease", "fire", ""].
 * Prefers an occurrence of the answer that isn't inside the clue, and keeps the link's own spelling.
 */
export function splitLink(link: string, clue: string, answer: string): [string, string, string] {
  const letters: number[] = []; // index in `link` of each letter
  for (let i = 0; i < link.length; i++) if (/[a-z]/i.test(link[i]!)) letters.push(i);
  const flat = normalize(link);
  const a = normalize(answer);
  const c = normalize(clue);
  const clueAt = flat.indexOf(c);
  let at = flat.indexOf(a);
  for (let i = at; i !== -1; i = flat.indexOf(a, i + 1)) {
    if (clueAt === -1 || i + a.length <= clueAt || i >= clueAt + c.length) {
      at = i;
      break;
    }
  }
  if (at === -1 || !a) return [link, "", ""];
  const start = letters[at]!;
  const end = letters[at + a.length - 1]! + 1;
  return [link.slice(0, start), link.slice(start, end), link.slice(end)];
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (state.guesses.some((g) => isCorrect(g, puzzle))) return "won";
  return state.guesses.length >= maxTries ? "lost" : "playing";
}

export function shareBody(state: State, puzzle: Puzzle): string {
  return state.guesses.map((g) => (isCorrect(g, puzzle) ? SHARE_EMOJI.hit : SHARE_EMOJI.miss)).join("");
}

/** The one-line recap under a finished board. It names the answer, so it never goes in the share text. */
export function reviewLine(state: State, puzzle: Puzzle, maxTries: number): string {
  const at = state.guesses.findIndex((g) => isCorrect(g, puzzle));
  if (at === 0) return "Found the thread on the first guess.";
  if (at > 0) return `Found the thread on guess ${at + 1} of ${maxTries}.`;
  return `Out of paws. The thread was ${puzzle.answer.toUpperCase()}.`;
}

export function restoreState(saved: unknown, maxTries: number): State {
  const guesses = (saved as State | null)?.guesses;
  if (!Array.isArray(guesses)) return { guesses: [] };
  return {
    guesses: guesses.filter((g): g is string => typeof g === "string" && normalize(g).length > 0 && g.length <= 30).slice(0, maxTries),
  };
}
