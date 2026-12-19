/** Tailtuck's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { crossesGap, lettersOf, occurrences, overlaps, type Span, squash } from "./text";

export interface Puzzle {
  /** A neutral title for the story, shown above it. Must not hint at the theme. */
  title: string;
  /** Mewtex's short story, 45 to 90 words, with the six words tucked across its gaps. */
  story: string;
  /** What the six words have in common, e.g. "Cheeses". Shown after the third find. */
  theme: string;
  /** The six tucked words, lowercase letters only. Each appears once in the story's letters and runs across a gap. */
  hidden: string[];
  /**
   * The theme's wider membership (the six, plus every other member a player might think of).
   * None of the others may appear anywhere in the story's letters, so every theme word a player
   * can find is one of the six.
   */
  categoryList: string[];
}

export const HIDDEN_COUNT = 6;
export const MIN_LEN = 4;
export const MAX_LEN = 8;
const MIN_WORDS = 45;
const MAX_WORDS = 90;
const MIN_CATEGORY = 15;
const STORY_CHARS = /^[A-Za-z .,;:!?'’"“”()\-–—\n]+$/;
const LABEL = /^[A-Za-z][A-Za-z ,'’-]{0,39}$/;

/** Where each hidden word sits in the story's letters, in story order. */
export function hiddenSpans(p: Pick<Puzzle, "story" | "hidden">): { word: string; span: Span }[] {
  const { chars } = lettersOf(p.story);
  return p.hidden
    .map((word) => ({ word, span: [chars.indexOf(word), chars.indexOf(word) + word.length] as Span }))
    .sort((a, b) => a.span[0] - b.span[0]);
}

/** Every reason the payload can't be played fairly; empty means it's good. */
export function puzzleProblems(raw: unknown): string[] {
  if (typeof raw !== "object" || raw === null) return ["expected an object"];
  const p = raw as Partial<Puzzle>;
  const out: string[] = [];
  if (typeof p.title !== "string" || !LABEL.test(p.title)) out.push("title: 1 to 40 letters, spaces and simple punctuation");
  if (typeof p.theme !== "string" || !LABEL.test(p.theme)) out.push("theme: 1 to 40 letters, spaces and simple punctuation");
  if (typeof p.story !== "string" || !STORY_CHARS.test(p.story)) {
    out.push("story: letters, spaces and simple punctuation only (no digits)");
    return out;
  }
  const words = p.story.trim().split(/\s+/).length;
  if (words < MIN_WORDS || words > MAX_WORDS) out.push(`story: ${MIN_WORDS} to ${MAX_WORDS} words (has ${words})`);
  if (!Array.isArray(p.hidden) || p.hidden.length !== HIDDEN_COUNT || !p.hidden.every((h) => typeof h === "string")) {
    out.push(`hidden: exactly ${HIDDEN_COUNT} words`);
    return out;
  }
  if (!Array.isArray(p.categoryList) || !p.categoryList.every((c) => typeof c === "string")) {
    out.push("categoryList: a list of words");
    return out;
  }
  const letters = lettersOf(p.story);
  const hidden = p.hidden;
  const spans: Span[] = [];
  if (new Set(hidden).size !== hidden.length) out.push("hidden: words must be different");
  for (const h of hidden) {
    if (!new RegExp(`^[a-z]{${MIN_LEN},${MAX_LEN}}$`).test(h)) {
      out.push(`hidden "${h}": ${MIN_LEN} to ${MAX_LEN} lowercase letters`);
      continue;
    }
    const at = occurrences(letters.chars, h);
    if (at.length !== 1) {
      out.push(`hidden "${h}": must appear exactly once in the story's letters (found ${at.length})`);
      continue;
    }
    const span: Span = [at[0]!, at[0]! + h.length];
    if (!crossesGap(letters, span)) out.push(`hidden "${h}": must run across a gap between words`);
    if (spans.some((s) => overlaps(s, span))) out.push(`hidden "${h}": overlaps another hidden word`);
    spans.push(span);
  }
  const members = p.categoryList.map(squash);
  if (members.length < MIN_CATEGORY) out.push(`categoryList: at least ${MIN_CATEGORY} members`);
  if (new Set(members).size !== members.length) out.push("categoryList: members must be different");
  for (const h of hidden) if (!members.includes(h)) out.push(`categoryList: missing hidden word "${h}"`);
  // Fair-miss rule: any other theme word in the story would be a find the rules don't count.
  for (const m of members) {
    if (m.length < MIN_LEN || hidden.includes(m)) continue;
    const stray = occurrences(letters.chars, m).filter((i) => !spans.some((s) => i >= s[0] && i + m.length <= s[1]));
    if (stray.length) out.push(`categoryList: "${m}" also appears in the story's letters`);
  }
  // The title and the story must not name the theme.
  if (typeof p.theme === "string" && typeof p.title === "string") {
    const stem = squash(p.theme).replace(/e?s$/, "");
    if (stem.length >= 3 && letters.chars.includes(stem)) out.push("story: names the theme");
    const title = squash(p.title);
    if (stem.length >= 3 && title.includes(stem)) out.push("title: names the theme");
    for (const h of hidden) if (title.includes(h)) out.push(`title: contains hidden word "${h}"`);
  }
  return out;
}

export function isValidPuzzle(raw: unknown): raw is Puzzle {
  return puzzleProblems(raw).length === 0;
}

export function parsePuzzle(raw: unknown): Puzzle {
  const problems = puzzleProblems(raw);
  if (problems.length) throw new Error(problems.join("; "));
  return raw as Puzzle;
}

/** The answer is the theme plus its six words, so a theme can come back only with new words; the options are the six words. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: `${p.theme}: ${[...p.hidden].sort().join(" ")}`, options: [...p.hidden] };
}
