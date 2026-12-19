/** Deep Scratch's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { buildLookup, DEEP_POINTS, isValidPuzzle, pointsTable, type Puzzle } from "./logic";
import { keyOf } from "./match";

export type { Puzzle };

/** The famous answers alone must score below this (out of 100): obvious play clears, but only just. */
export const OBVIOUS_MAX_SCORE = 40;
/** Wrong answers that cost a try, per answer to name: enough traps that guessing doesn't clear it. */
export const TRAPS_PER_PICK = 4;

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) {
    throw new Error("expected a prompt, a pageview period, answers with views and aliases, and other names with notes");
  }
  return raw;
}

/** The category is what the player has to name; its answers are the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: `${p.prompt} (${p.detail})`, options: p.answers.map((a) => a.name) };
}

/**
 * Fairness and depth checks for a daily puzzle or a level (fast: no simulation;
 * the bot simulations live in src/difficulty.test.ts):
 * every name and alias a player types reaches its own entry, the most-read
 * answers alone score low, and there are real traps to avoid.
 */
export function qualityProblems(p: Puzzle): string[] {
  const problems: string[] = [];
  const table = buildLookup(p);
  const check = (text: string, owner: string, kind: "answer" | "other", index: number) => {
    const ref = table.get(keyOf(text));
    if (!ref) problems.push(`"${text}" (${owner}) has no letters to match`);
    else if (ref.kind !== kind || ref.index !== index) {
      const holder = ref.kind === "answer" ? p.answers[ref.index]!.name : p.others[ref.index]!.name;
      problems.push(`"${text}" (${owner}) is taken by ${holder}`);
    }
  };
  p.answers.forEach((a, i) => [a.name, ...a.aliases].forEach((t) => check(t, a.name, "answer", i)));
  p.others.forEach((o, i) => [o.name, ...o.aliases].forEach((t) => check(t, o.name, "other", i)));

  const points = pointsTable(p);
  const famous = p.answers
    .map((a, i) => ({ views: a.views, points: points[i]! }))
    .sort((a, b) => b.views - a.views)
    .slice(0, p.picks);
  const obvious = Math.round((famous.reduce((sum, a) => sum + a.points, 0) / (p.picks * DEEP_POINTS)) * 100);
  if (obvious >= OBVIOUS_MAX_SCORE) {
    problems.push(`the ${p.picks} most-read answers score ${obvious}/100; they should score under ${OBVIOUS_MAX_SCORE}`);
  }

  const traps = p.others.filter((o) => o.costly).length;
  if (traps < p.picks * TRAPS_PER_PICK) {
    problems.push(`only ${traps} wrong answers cost a try; need at least ${p.picks * TRAPS_PER_PICK}`);
  }
  return problems;
}
