/** Pure rules for Common Thread. No DOM here, so it is easy to test. */
import { OUT_OF_TRIES, triesLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export type Status = "playing" | "won" | "lost";

/** One hidden word and the four clues it links. */
export interface Round {
  /** Four clue words. The first three show at the start; the fourth is the first hint. */
  clues: string[];
  /** The hidden word. */
  answer: string;
  /** Other spellings to accept, e.g. a plural. */
  accept?: string[];
  /** The phrase each clue makes with the answer, revealed at the end. Same order as clues. */
  links: string[];
}

/** A day's puzzle: three rounds in a row, sharing one set of tries. */
export interface Puzzle {
  rounds: Round[];
}

/** Every guess in order. A correct guess ends its round, so the rounds can be read back from this list. */
export interface State {
  guesses: string[];
}

export const ROUNDS = 3;
export const CLUE_COUNT = 4;
export const START_CLUES = 3;

/** Lowercase letters only: "Fire!" → "fire". */
export function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, "");
}

const WORD = /^[A-Za-z][A-Za-z '-]{0,23}$/;

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const rounds = (p as Puzzle).rounds;
  if (!Array.isArray(rounds) || rounds.length !== ROUNDS || !rounds.every(isValidRound)) return false;
  // Each round's answer must be new, or a word could solve two rounds at once.
  return rounds.every((r, i) => rounds.every((o, j) => i === j || ![o.answer, ...(o.accept ?? [])].some((a) => isCorrect(a, r))));
}

export function isValidRound(p: unknown): p is Round {
  if (typeof p !== "object" || p === null) return false;
  const q = p as Round;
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

export function isCorrect(guess: string, round: Round): boolean {
  const g = normalize(guess);
  return [round.answer, ...(round.accept ?? [])].some((a) => normalize(a) === g);
}

export interface RoundPlay {
  round: Round;
  /** Guesses made in this round, in order; the last one is correct when `solved`. */
  guesses: string[];
  solved: boolean;
}

/** The rounds reached so far, with each one's guesses. The last entry is the current round unless all are solved. */
export function roundsPlayed(state: State, puzzle: Puzzle): RoundPlay[] {
  const out: RoundPlay[] = [];
  let i = 0;
  let current: RoundPlay | undefined;
  for (const g of state.guesses) {
    if (i >= puzzle.rounds.length) break;
    if (!current) {
      current = { round: puzzle.rounds[i]!, guesses: [], solved: false };
      out.push(current);
    }
    current.guesses.push(g);
    if (isCorrect(g, current.round)) {
      current.solved = true;
      current = undefined;
      i++;
    }
  }
  if (!current && i < puzzle.rounds.length) out.push({ round: puzzle.rounds[i]!, guesses: [], solved: false });
  return out;
}

/** The round being played (or the last one, once it's over). */
export function currentRound(state: State, puzzle: Puzzle): RoundPlay {
  return roundsPlayed(state, puzzle).at(-1)!;
}

/** Wrong guesses in a round. */
export function misses(play: RoundPlay): number {
  return play.guesses.filter((g) => !isCorrect(g, play.round)).length;
}

export interface Hints {
  clues: string[];
  /** Answer length, after two misses. */
  length: number | null;
  /** First letter, after three misses. */
  first: string | null;
}

/** What the player can see of a round after `missCount` wrong guesses in it. */
export function hints(round: Round, missCount: number): Hints {
  const answer = normalize(round.answer);
  return {
    clues: round.clues.slice(0, missCount >= 1 ? CLUE_COUNT : START_CLUES),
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
  const played = roundsPlayed(state, puzzle);
  if (played.length === puzzle.rounds.length && played.every((r) => r.solved)) return "won";
  return state.guesses.length >= maxTries ? "lost" : "playing";
}

/**
 * Cat-themed and spoiler-free: one row of squares per round reached, then the tries left as paws, or a sad cat if a
 * word got away. "🟪 / ⬛⬛🟪 / ⬛🟪" (three rows) found all three words in six guesses.
 */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const rows = roundsPlayed(state, puzzle)
    .filter((r) => r.guesses.length > 0)
    .map((r) => r.guesses.map((g) => (isCorrect(g, r.round) ? SHARE_EMOJI.hit : SHARE_EMOJI.miss)).join(""));
  if (statusOf(state, puzzle, maxTries) !== "won") return [...rows, "😿"].join("\n");
  const left = maxTries - state.guesses.length;
  return [...rows, ...(left > 0 ? [PAW.repeat(left)] : [])].join("\n");
}

export interface Score {
  /** 0..100: all three words on their first guess is 100, stepping down to 40 when the last try finds the last word. */
  score: number;
  /** Every word found on its first guess, before any hint. */
  perfect: boolean;
  /** The standard tries line, e.g. "Solved in 5/8". */
  scoreLabel: string;
}

/** Attempts model from the Purrhaps Game Standard: fewer guesses for all three words is better. Finding all three is a pass. */
export function scoreOf(state: State, puzzle: Puzzle, maxTries: number): Score {
  if (statusOf(state, puzzle, maxTries) !== "won") return { score: 0, perfect: false, scoreLabel: OUT_OF_TRIES };
  const used = state.guesses.length;
  const least = puzzle.rounds.length;
  const score = maxTries <= least ? 100 : Math.round(40 + (60 * (maxTries - used)) / (maxTries - least));
  return { score, perfect: used === least, scoreLabel: triesLabel(used, maxTries) };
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

/** The one-line recap under a finished puzzle. It can name answers, so it never goes in the share text. */
export function reviewLine(state: State, puzzle: Puzzle, maxTries: number): string {
  const played = roundsPlayed(state, puzzle);
  const found = played.filter((r) => r.solved).length;
  const used = state.guesses.length;
  if (statusOf(state, puzzle, maxTries) === "won") {
    return used === puzzle.rounds.length ? "All three words on the first guess." : `All three words in ${used} of ${maxTries} tries.`;
  }
  return `Out of tries on word ${played.length} of ${puzzle.rounds.length}. You found ${found}.`;
}

export function restoreState(saved: unknown, maxTries: number): State {
  const guesses = (saved as State | null)?.guesses;
  if (!Array.isArray(guesses)) return { guesses: [] };
  return {
    guesses: guesses.filter((g): g is string => typeof g === "string" && normalize(g).length > 0 && g.length <= 30).slice(0, maxTries),
  };
}
