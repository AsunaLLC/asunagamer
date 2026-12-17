/** Pure rules for Common Thread. No DOM here, so it is easy to test. */
import { OUT_OF_PAWS, triesLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export type Status = "playing" | "won" | "lost";

export interface Puzzle {
  /** Four clue words. The first two show at the start; each miss or skip shows the next. */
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
export const START_CLUES = 2;
/** A skipped turn: the player asks for the next clue, which uses a try. */
export const PASS = "*";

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
  if (guess === PASS) return false;
  const g = normalize(guess);
  return [puzzle.answer, ...(puzzle.accept ?? [])].some((a) => normalize(a) === g);
}

export function misses(state: State, puzzle: Puzzle): number {
  return state.guesses.filter((g) => !isCorrect(g, puzzle)).length;
}

export interface Hints {
  clues: string[];
}

/**
 * What the player can see after `missCount` wrong guesses or skips: two
 * clues, then one more each time. No length or letter hints: the clues are
 * the only help, and finding the thread from fewer of them scores higher.
 */
export function hints(puzzle: Puzzle, missCount: number): Hints {
  return { clues: puzzle.clues.slice(0, Math.min(CLUE_COUNT, START_CLUES + missCount)) };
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

/**
 * Cat-themed and spoiler-free: one square per guess (orange for a skipped
 * turn), then the paws left over, or a sad cat if the thread got away.
 * "⬛🟪 🐾" is found on the second guess with a paw to spare.
 */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const grid = state.guesses.map((g) => (isCorrect(g, puzzle) ? SHARE_EMOJI.hit : g === PASS ? SHARE_EMOJI.near : SHARE_EMOJI.miss)).join("");
  if (statusOf(state, puzzle, maxTries) !== "won") return `${grid} 😿`;
  const left = maxTries - state.guesses.length;
  return left > 0 ? `${grid} ${PAW.repeat(left)}` : grid;
}

export interface Score {
  /** 0..100: found on the first guess is 100, stepping down to 40 on the last guess; not found is 0. */
  score: number;
  /** Found on the first guess, from the first two clues. */
  perfect: boolean;
  /** Single line, cat-themed and spoiler-free, e.g. "Solved in 3/5". */
  scoreLabel: string;
}

/** Attempts model from the Purrhaps Game Standard. Any find within the paws is a pass. */
export function scoreOf(state: State, puzzle: Puzzle, maxTries: number): Score {
  const at = state.guesses.findIndex((g) => isCorrect(g, puzzle));
  if (at === -1) return { score: 0, perfect: false, scoreLabel: OUT_OF_PAWS };
  const score = maxTries <= 1 ? 100 : Math.round(40 + (60 * (maxTries - 1 - at)) / (maxTries - 1));
  return { score, perfect: at === 0, scoreLabel: triesLabel(at + 1, maxTries) };
}

/** Everything the host needs once the game is over. */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): CompleteResult {
  return {
    outcome: statusOf(state, puzzle, maxTries) === "won" ? "won" : "lost",
    tries: state.guesses.length,
    shareBody: shareBody(state, puzzle, maxTries),
    ...scoreOf(state, puzzle, maxTries),
  };
}

/** The one-line recap under a finished board. It names the answer, so it never goes in the share text. */
export function reviewLine(state: State, puzzle: Puzzle, maxTries: number): string {
  const at = state.guesses.findIndex((g) => isCorrect(g, puzzle));
  if (at === 0) return "Found the thread from just two clues.";
  if (at > 0) return `Found the thread on guess ${at + 1} of ${maxTries}.`;
  return `Out of paws. The thread was ${puzzle.answer.toUpperCase()}.`;
}

export function restoreState(saved: unknown, maxTries: number): State {
  const guesses = (saved as State | null)?.guesses;
  if (!Array.isArray(guesses)) return { guesses: [] };
  return {
    guesses: guesses
      .filter((g): g is string => typeof g === "string" && (g === PASS || normalize(g).length > 0) && g.length <= 30)
      .slice(0, maxTries),
  };
}
