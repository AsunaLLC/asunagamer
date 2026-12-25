/**
 * Puzzle content rules. A game may come back on another day, but never with
 * the same answer or the same content.
 *
 * Each game exports `contentKeys(puzzle)` from `games/<id>/src/content.ts`:
 * its answer, and the options (or other content) it presents. Keys are
 * compared after `normalizeKey`, so case, spacing and punctuation don't make a
 * repeat look new.
 */

export interface ContentKeys {
  /** What the player has to find. Must never repeat within a game. */
  answer: string;
  /** What the player picks from or works with. The same set must never repeat within a game. */
  options: string[];
}

export interface KeyedPuzzle {
  /** The day's number; 0 for a retired day (`label` names it). */
  puzzleNumber: number;
  /** How messages name the day, when not `#puzzleNumber` (a retired day). */
  label?: string;
  slot: number;
  game: string;
  keys: ContentKeys;
}

/** Lowercase, strip accents and punctuation, collapse spaces. */
export function normalizeKey(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.\-]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function optionSet(options: readonly string[]): string {
  return [...new Set(options.map(normalizeKey))].sort().join(" | ");
}

/** What two puzzles of `game` must not share: equal `answer` or `content` strings are a repeat. */
export function repeatKeys(game: string, keys: ContentKeys): { answer: string; content: string } {
  return { answer: `${game}\n${normalizeKey(keys.answer)}`, content: `${game}\n${optionSet(keys.options)}` };
}

/**
 * Every repeat across the schedule, as human-readable problems (empty when
 * the content is all new). Earlier days win; the later puzzle is reported.
 */
export function findRepeats(puzzles: readonly KeyedPuzzle[]): string[] {
  const problems: string[] = [];
  const answers = new Map<string, KeyedPuzzle>();
  const sets = new Map<string, KeyedPuzzle>();
  const ordered = [...puzzles].sort((a, b) => a.puzzleNumber - b.puzzleNumber || a.slot - b.slot);
  for (const p of ordered) {
    const where = `${p.label ?? `#${p.puzzleNumber}`} puzzle ${p.slot} (${p.game})`;
    const { answer, content: set } = repeatKeys(p.game, p.keys);
    const earlierAnswer = answers.get(answer);
    if (earlierAnswer) {
      problems.push(`${where} repeats the answer "${p.keys.answer}" from ${earlierAnswer.label ?? `#${earlierAnswer.puzzleNumber}`}`);
    } else {
      answers.set(answer, p);
    }
    const earlierSet = sets.get(set);
    if (earlierSet) {
      problems.push(`${where} repeats the content of ${earlierSet.label ?? `#${earlierSet.puzzleNumber}`}`);
    } else {
      sets.set(set, p);
    }
  }
  return problems;
}
