/** Nap Spotter's payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { BOTS, withinPar } from "./bots";
import { type Puzzle, puzzleProblem } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

const tile = ([r, c]: [number, number]) => `${"abcdef"[c]}${r + 1}`;
const sorted = (cells: [number, number][]) => cells.map(tile).sort().join(" ");

/**
 * The room (furniture and cushions) is what the player works with, and the
 * room plus the cats is the answer: neither may come back.
 */
export function contentKeys(p: Puzzle): ContentKeys {
  const room = `furniture ${sorted(p.furniture.flatMap((f) => f.cells))} cushions ${sorted(p.cushions)}`;
  return { answer: `${room} cats ${sorted(p.cats)}`, options: [room] };
}

/** Seeded runs per bot in the quality gate, and the most of them a bot may finish within par. */
export const QUALITY_RUNS = 20;
export const QUALITY_MAX_PAR = 16;

/**
 * The room must reward planning the looks. Two bots that track every hiding
 * perfectly but don't plan (looking from any tile that still tells hidings
 * apart, or from the tile that shades half the cushions still in play) must
 * miss par now and then: at most 16 of 20 seeded runs each within par.
 * Rooms where any useful look reaches par are rooms with no strategy.
 */
export function qualityProblems(p: Puzzle): string[] {
  const out: string[] = [];
  for (const [name, how] of [
    ["careful", "from any useful tile"],
    ["halves", "to shade half the cushions"],
  ] as const) {
    const n = withinPar(p, BOTS[name]!, QUALITY_RUNS);
    if (n > QUALITY_MAX_PAR) out.push(`too easy: looking ${how} made par in ${n} of ${QUALITY_RUNS} runs (at most ${QUALITY_MAX_PAR})`);
  }
  return out;
}
