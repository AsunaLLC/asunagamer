/** Pure rules for Common Thread. No DOM here, so it is easy to test. */
import { averageParts, grade } from "@purrhaps/play/grade";
import { countLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { SHARE_EMOJI } from "@purrhaps/theme";

export type Status = "playing" | "won" | "lost";

/** One hidden word and the four clues it links. */
export interface Round {
  /** Four clue words. The first two show at the start; the third and fourth are the first two hints. */
  clues: string[];
  /** The hidden word. */
  answer: string;
  /** Other spellings to accept, e.g. a plural. */
  accept?: string[];
  /**
   * How each clue links to the answer, revealed at the end. Same order as clues. Either the compound
   * word or phrase they make ("firefly", "camp fire") or, for a link by meaning, a short line that
   * names both ("A fire is hot").
   */
  links: string[];
}

/** A day's puzzle: three rounds in a row. Each word has its own tries, so every player reaches all three. */
export interface Puzzle {
  rounds: Round[];
}

/** Every guess in order. A correct guess, or a word's last try, ends its round, so the rounds can be read back from this list. */
export interface State {
  guesses: string[];
}

export const ROUNDS = 3;
export const CLUE_COUNT = 4;
export const START_CLUES = 2;

/** Each word's tries: the manifest's `maxTries` covers all three words. */
export function triesPerWord(maxTries: number): number {
  return Math.max(1, Math.floor(maxTries / ROUNDS));
}

/** Lowercase letters only: "Fire!" → "fire". */
export function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, "");
}

const WORD = /^[A-Za-z][A-Za-z '-]{0,23}$/;
/** A link: a compound, a phrase or a short line linking by meaning. */
const LINK = /^[A-Za-z][A-Za-z ,'-]{0,47}$/;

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
  const links = Array.isArray(q.links) && q.links.length === CLUE_COUNT && q.links.every((x) => typeof x === "string" && LINK.test(x));
  if (!words(q.clues, CLUE_COUNT) || !links) return false;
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
  /** Solved, or out of tries: the word is shown and play moves on. */
  ended: boolean;
}

/** The rounds reached so far, with each one's guesses. The last entry is the current round until all three have ended. */
export function roundsPlayed(state: State, puzzle: Puzzle, maxTries: number): RoundPlay[] {
  const perWord = triesPerWord(maxTries);
  const out: RoundPlay[] = [];
  let i = 0;
  let current: RoundPlay | undefined;
  for (const g of state.guesses) {
    if (i >= puzzle.rounds.length) break;
    if (!current) {
      current = { round: puzzle.rounds[i]!, guesses: [], solved: false, ended: false };
      out.push(current);
    }
    current.guesses.push(g);
    current.solved = isCorrect(g, current.round);
    current.ended = current.solved || current.guesses.length >= perWord;
    if (current.ended) {
      current = undefined;
      i++;
    }
  }
  if (!current && i < puzzle.rounds.length) out.push({ round: puzzle.rounds[i]!, guesses: [], solved: false, ended: false });
  return out;
}

/** The round being played (or the last one, once it's over). */
export function currentRound(state: State, puzzle: Puzzle, maxTries: number): RoundPlay {
  return roundsPlayed(state, puzzle, maxTries).at(-1)!;
}

/** Tries left on the word being played. */
export function triesLeft(state: State, puzzle: Puzzle, maxTries: number): number {
  const play = currentRound(state, puzzle, maxTries);
  return play.ended ? 0 : triesPerWord(maxTries) - play.guesses.length;
}

/** Wrong guesses in a round. */
export function misses(play: RoundPlay): number {
  return play.guesses.filter((g) => !isCorrect(g, play.round)).length;
}

export interface Hints {
  clues: string[];
  /** Answer length, after three misses. */
  length: number | null;
  /** First letter: never shown since 0.7.0 (it made the last try a giveaway). Kept for the board's blanks. */
  first: string | null;
}

/** What the player can see of a round after `missCount` wrong guesses in it: a clue per miss, then the length. */
export function hints(round: Round, missCount: number): Hints {
  const answer = normalize(round.answer);
  return {
    clues: round.clues.slice(0, Math.min(CLUE_COUNT, START_CLUES + missCount)),
    length: missCount >= CLUE_COUNT - START_CLUES + 1 ? answer.length : null,
    first: null,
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

/**
 * One word's score, 0..100: found on the first try is 100, stepping down evenly to 40 on its last try; not found is 0.
 * With 4 tries a word that's found scores 100, 80, 60 or 40.
 */
export function wordScore(play: RoundPlay, maxTries: number): number {
  if (!play.solved) return 0;
  const perWord = triesPerWord(maxTries);
  if (perWord <= 1) return 100;
  return Math.round(40 + (60 * (perWord - play.guesses.length)) / (perWord - 1));
}

function allEnded(played: RoundPlay[], puzzle: Puzzle): boolean {
  return played.length === puzzle.rounds.length && played.every((r) => r.ended);
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  const played = roundsPlayed(state, puzzle, maxTries);
  if (!allEnded(played, puzzle)) return "playing";
  return grade(scoreOf(state, puzzle, maxTries)).outcome;
}

/**
 * Cat-themed and spoiler-free: one row of squares per word, with a sad cat on any word that got away.
 * "🟪 / ⬛⬛🟪 / ⬛⬛⬛⬛ 😿" found two words and missed the third.
 */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  return roundsPlayed(state, puzzle, maxTries)
    .filter((r) => r.guesses.length > 0)
    .map((r) => {
      const row = r.guesses.map((g) => (isCorrect(g, r.round) ? SHARE_EMOJI.hit : SHARE_EMOJI.miss)).join("");
      return r.solved ? row : `${row} 😿`;
    })
    .join("\n");
}

export interface Score {
  /** 0..100: the average of the three word scores. */
  score: number;
  /** Every word found on its first guess, before any hint. */
  perfect: boolean;
  /** The standard count line: the three words' points out of 300, e.g. "260/300 points". */
  scoreLabel: string;
}

/** Points model: each word scores on its own (`wordScore`), and the puzzle scores their average. */
export function scoreOf(state: State, puzzle: Puzzle, maxTries: number): Score {
  const played = roundsPlayed(state, puzzle, maxTries);
  const words = puzzle.rounds.map((_, i) => (played[i] ? wordScore(played[i]!, maxTries) : 0));
  const total = words.reduce((sum, w) => sum + w, 0);
  const best = 100 * puzzle.rounds.length;
  // Typing words blind never finds one, so the chance line is no words: any word found is Cleared.
  const score = averageParts(words);
  const perfect = allEnded(played, puzzle) && played.every((r) => r.solved && r.guesses.length === 1);
  return { score, perfect, scoreLabel: countLabel(total, best, "points") };
}

/** Everything the host needs once the game is over. */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): CompleteResult {
  const { score, perfect, scoreLabel } = scoreOf(state, puzzle, maxTries);
  return {
    ...grade({ score, perfect }),
    tries: state.guesses.length,
    shareBody: shareBody(state, puzzle, maxTries),
    scoreLabel,
  };
}

export function restoreState(saved: unknown, maxTries: number): State {
  const guesses = (saved as State | null)?.guesses;
  if (!Array.isArray(guesses)) return { guesses: [] };
  return {
    guesses: guesses.filter((g): g is string => typeof g === "string" && normalize(g).length > 0 && g.length <= 30).slice(0, maxTries),
  };
}
