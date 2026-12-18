/**
 * Pure rules for Shedding Season. No DOM here, so it is easy to test.
 *
 * A word sheds one letter per rung, down to three letters, and the letters
 * left always rearrange into the next rung's word: STRANGE, GARNET, ANGER,
 * GEAR, EAR. The player sees the top word's letters jumbled (the fur ball)
 * and a clue for every rung, and solves the rungs in any order. Neighbouring
 * rungs constrain each other, so a solved rung narrows the ones beside it.
 * A wrong word costs a paw. Words that can't fit (wrong letters, or not one
 * letter off a solved neighbour) are refused for free.
 */
import { grade, SLOWEST_SOLVE } from "@purrhaps/play/grade";
import { countLabel, OUT_OF_PAWS, triesLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import type { CompleteResult } from "@purrhaps/sdk";

export const MIN_RUNGS = 4;
export const MAX_RUNGS = 6;
export const BOTTOM = 3;

export interface Rung {
  word: string;
  clue: string;
}

/** The payload: rungs from the longest word down to a three-letter one. */
export interface Puzzle {
  rungs: Rung[];
}

export interface State {
  /** Every word pounced, in order: [rung index, word]. */
  pounces: [number, string][];
}

export type Status = "playing" | "won" | "lost";

/** Letter counts of a word. */
function counts(word: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const ch of word) m.set(ch, (m.get(ch) ?? 0) + 1);
  return m;
}

/** The letter `big` has that `small` doesn't, if `small` is exactly `big` minus one letter. */
export function shedLetter(big: string, small: string): string | null {
  if (big.length !== small.length + 1) return null;
  const left = counts(big);
  for (const ch of small) {
    const n = left.get(ch) ?? 0;
    if (!n) return null;
    left.set(ch, n - 1);
  }
  for (const [ch, n] of left) if (n) return ch;
  return null;
}

/** Can `word` be made from `pool`'s letters? */
export function fromPool(word: string, pool: string): boolean {
  const left = counts(pool);
  for (const ch of word) {
    const n = left.get(ch) ?? 0;
    if (!n) return false;
    left.set(ch, n - 1);
  }
  return true;
}

export const normalize = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, "");

export function puzzleProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "puzzle must be an object";
  const rungs = (p as Puzzle).rungs;
  if (!Array.isArray(rungs) || rungs.length < MIN_RUNGS || rungs.length > MAX_RUNGS) return `rungs must be a list of ${MIN_RUNGS}–${MAX_RUNGS}`;
  for (const [i, r] of (rungs as unknown[]).entries()) {
    const rung = r as Partial<Rung> | null;
    if (!rung || typeof rung.word !== "string" || !/^[A-Z]+$/.test(rung.word)) return `rung ${i + 1}: word must be capital letters A–Z`;
    if (typeof rung.clue !== "string" || !rung.clue.trim() || rung.clue.length > 80) return `rung ${i + 1}: clue must be 1–80 characters`;
    if (normalize(rung.clue).includes(rung.word)) return `rung ${i + 1}: the clue gives away the word`;
  }
  const words = (rungs as Rung[]).map((r) => r.word);
  if (words.at(-1)!.length !== BOTTOM) return `the last rung must be a ${BOTTOM}-letter word`;
  for (let i = 1; i < words.length; i++) {
    if (!shedLetter(words[i - 1]!, words[i]!)) return `rung ${i + 1} must be rung ${i} minus one letter, rearranged`;
  }
  if (new Set(words).size !== words.length) return "every rung needs a different word";
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

/** The top word's letters, jumbled the same way every time (and never spelling the word). */
export function furBall(p: Puzzle): string {
  const word = p.rungs[0]!.word;
  let seed = 0;
  for (const r of p.rungs) for (const ch of r.word + r.clue) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
  const letters = [...word].sort();
  for (let i = letters.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    const j = seed % (i + 1);
    [letters[i], letters[j]] = [letters[j]!, letters[i]!];
  }
  const out = letters.join("");
  return out === word ? out.slice(1) + out[0] : out;
}

export function solved(state: State, p: Puzzle): boolean[] {
  return p.rungs.map((r, i) => state.pounces.some(([j, w]) => j === i && w === r.word));
}

export function misses(state: State, p: Puzzle): number {
  return state.pounces.filter(([i, w]) => p.rungs[i]?.word !== w).length;
}

/** Every rung solved ends it; out of paws, any rung solved clears it (random letters almost never solve one). */
export function statusOf(state: State, p: Puzzle, maxTries: number): Status {
  const done = solved(state, p);
  if (done.every(Boolean)) return "won";
  if (misses(state, p) < maxTries) return "playing";
  return done.some(Boolean) ? "won" : "lost";
}

export type PounceProblem = "over" | "solved" | "length" | "letters" | "above" | "below" | "again" | null;

/** Why this word can't be pounced on this rung (free), or null. */
export function pounceProblem(state: State, p: Puzzle, maxTries: number, rung: number, raw: string): PounceProblem {
  if (statusOf(state, p, maxTries) !== "playing") return "over";
  const done = solved(state, p);
  if (done[rung]) return "solved";
  const word = normalize(raw);
  const target = p.rungs[rung]!.word;
  if (word.length !== target.length) return "length";
  if (!fromPool(word, p.rungs[0]!.word)) return "letters";
  if (rung > 0 && done[rung - 1] && !shedLetter(p.rungs[rung - 1]!.word, word)) return "above";
  if (rung < p.rungs.length - 1 && done[rung + 1] && !shedLetter(word, p.rungs[rung + 1]!.word)) return "below";
  if (state.pounces.some(([i, w]) => i === rung && w === word)) return "again";
  return null;
}

export function pounce(state: State, p: Puzzle, maxTries: number, rung: number, raw: string): State {
  if (pounceProblem(state, p, maxTries, rung, raw)) return state;
  return { pounces: [...state.pounces.map((x) => [...x] as [number, string]), [rung, normalize(raw)]] };
}

/** The whole ladder: no slips is Purrfect, 15 less per slip. */
export function scoreFor(slips: number): number {
  return [100, 85, 70, 55][slips] ?? SLOWEST_SOLVE;
}

/** Out of paws partway down: Cleared, more for more rungs. */
export function partScore(got: number, total: number): number {
  return got === 0 ? 0 : Math.max(1, Math.round(((SLOWEST_SOLVE - 1) * got) / total));
}

export function shareBody(state: State, p: Puzzle): string {
  const done = solved(state, p);
  const row = p.rungs
    .map((r, i) => {
      if (!done[i]) return SHARE_EMOJI.miss;
      const wrong = state.pounces.some(([j, w]) => j === i && w !== r.word);
      return wrong ? SHARE_EMOJI.near : SHARE_EMOJI.hit;
    })
    .join("");
  const slips = misses(state, p);
  return `${PAW} ${p.rungs[0]!.word.length} letters down to ${BOTTOM}\n${row}\n${slips === 0 ? "No slips" : `${slips} slip${slips === 1 ? "" : "s"}`}`;
}

export function resultOf(state: State, p: Puzzle, maxTries: number): CompleteResult | null {
  const status = statusOf(state, p, maxTries);
  if (status === "playing") return null;
  const slips = misses(state, p);
  const shareText = shareBody(state, p);
  const total = p.rungs.length;
  const got = solved(state, p).filter(Boolean).length;
  if (got < total) {
    const scoreLabel = got ? countLabel(got, total, "rungs") : OUT_OF_PAWS;
    return { ...grade({ score: partScore(got, total) }), tries: maxTries, shareBody: shareText, scoreLabel };
  }
  const tries = Math.min(maxTries, slips + 1);
  return { ...grade({ score: scoreFor(slips), perfect: slips === 0 }), tries, shareBody: shareText, scoreLabel: triesLabel(tries, maxTries) };
}

export function restoreState(saved: unknown, p: Puzzle, maxTries: number): State {
  const raw = (saved as Partial<State> | null)?.pounces;
  let state: State = { pounces: [] };
  if (!Array.isArray(raw)) return state;
  for (const x of raw as unknown[]) {
    if (!Array.isArray(x) || x.length !== 2 || !Number.isInteger(x[0]) || typeof x[1] !== "string") break;
    const [i, w] = x as [number, string];
    if (i < 0 || i >= p.rungs.length) break;
    const next = pounce(state, p, maxTries, i, w);
    if (next === state) break;
    state = next;
  }
  return state;
}

/** The how-to-play demo (not a real puzzle). */
export const DEMO: Puzzle = {
  rungs: [
    { word: "PLANET", clue: "Mars, for one" },
    { word: "PLANT", clue: "It grows in a pot" },
    { word: "PANT", clue: "Breathe hard" },
    { word: "ANT", clue: "Tiny picnic pest" },
  ],
};
