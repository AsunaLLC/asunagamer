/** Pure game rules for Word Hunt. No DOM here, so it is easy to test. */
import words4Raw from "./data/words4.txt?raw";
import words5Raw from "./data/words5.txt?raw";

export const WORD_LENGTH = 5;

export type Mark = "hit" | "near" | "miss";

export interface Puzzle {
  answer: string;
}

export interface State {
  guesses: string[];
}

const WORDS5 = new Set(words5Raw.split("\n").filter(Boolean));
const WORDS4 = new Set(words4Raw.split("\n").filter(Boolean));

export function isValidPuzzle(p: unknown): p is Puzzle {
  return (
    typeof p === "object" &&
    p !== null &&
    typeof (p as Puzzle).answer === "string" &&
    /^[a-z]{5}$/.test((p as Puzzle).answer)
  );
}

/** Dictionary check. Accepts simple plurals (four-letter word + "s") and the answer itself. */
export function isAllowedGuess(guess: string, answer: string): boolean {
  if (!/^[a-z]{5}$/.test(guess)) return false;
  if (guess === answer || WORDS5.has(guess)) return true;
  return guess.endsWith("s") && WORDS4.has(guess.slice(0, 4));
}

/** Score a guess. Repeated letters are only marked as often as they occur in the answer. */
export function scoreGuess(guess: string, answer: string): Mark[] {
  const marks: Mark[] = Array(WORD_LENGTH).fill("miss");
  const remaining = new Map<string, number>();

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === answer[i]) marks[i] = "hit";
    else remaining.set(answer[i]!, (remaining.get(answer[i]!) ?? 0) + 1);
  }
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (marks[i] === "hit") continue;
    const left = remaining.get(guess[i]!) ?? 0;
    if (left > 0) {
      marks[i] = "near";
      remaining.set(guess[i]!, left - 1);
    }
  }
  return marks;
}

export type Status = "playing" | "won" | "lost";

export function statusOf(state: State, answer: string, maxTries: number): Status {
  if (state.guesses.includes(answer)) return "won";
  return state.guesses.length >= maxTries ? "lost" : "playing";
}

/** Best mark seen per letter, for colouring the on-screen keyboard. */
export function letterMarks(state: State, answer: string): Map<string, Mark> {
  const rank: Record<Mark, number> = { miss: 0, near: 1, hit: 2 };
  const out = new Map<string, Mark>();
  for (const guess of state.guesses) {
    scoreGuess(guess, answer).forEach((mark, i) => {
      const letter = guess[i]!;
      const prev = out.get(letter);
      if (!prev || rank[mark] > rank[prev]) out.set(letter, mark);
    });
  }
  return out;
}

const EMOJI: Record<Mark, string> = { hit: "🟦", near: "🟨", miss: "⬛" };

export function shareBody(state: State, answer: string): string {
  return state.guesses.map((g) => scoreGuess(g, answer).map((m) => EMOJI[m]).join("")).join("\n");
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, maxTries: number): State {
  const guesses = (saved as State | null)?.guesses;
  if (!Array.isArray(guesses)) return { guesses: [] };
  return { guesses: guesses.filter((g) => typeof g === "string" && /^[a-z]{5}$/.test(g)).slice(0, maxTries) };
}
