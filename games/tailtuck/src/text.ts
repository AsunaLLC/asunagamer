/**
 * The story as a run of letters. Spaces, punctuation and line breaks are skipped,
 * so a hidden word can run from the end of one word into the start of the next.
 * DOM-free: the rules, the content checks and the view all read the story through this.
 */

export interface Letters {
  /** Every letter of the story, lowercased, in order. */
  chars: string;
  /** For each letter, its index in the story string. */
  pos: number[];
  /** For each letter, which word of the story it belongs to (0-based). */
  word: number[];
}

const LETTER = /[A-Za-z]/;
/** Apostrophes stay inside a word ("Mewtex's" is one word); every other non-letter ends it. */
const JOINER = /['’]/;

export function lettersOf(story: string): Letters {
  const chars: string[] = [];
  const pos: number[] = [];
  const word: number[] = [];
  let current = 0;
  let inWord = false;
  for (let i = 0; i < story.length; i++) {
    const c = story[i]!;
    if (LETTER.test(c)) {
      chars.push(c.toLowerCase());
      pos.push(i);
      word.push(current);
      inWord = true;
    } else if (inWord && !JOINER.test(c)) {
      current++;
      inWord = false;
    }
  }
  return { chars: chars.join(""), pos, word };
}

/** A run of letters: `start` inclusive, `end` exclusive, in letter indices. */
export type Span = readonly [start: number, end: number];

/** True when the run spans at least two words of the story. */
export function crossesGap(letters: Letters, [start, end]: Span): boolean {
  return end - start >= 2 && letters.word[start] !== letters.word[end - 1];
}

/** Every place `needle` occurs in the letter run (overlapping occurrences included). */
export function occurrences(chars: string, needle: string): number[] {
  const out: number[] = [];
  if (!needle) return out;
  for (let i = chars.indexOf(needle); i >= 0; i = chars.indexOf(needle, i + 1)) out.push(i);
  return out;
}

export const overlaps = (a: Span, b: Span) => a[0] < b[1] && b[0] < a[1];

/** Lowercase letters only: "Great Dane" → "greatdane". */
export function squash(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, "");
}
