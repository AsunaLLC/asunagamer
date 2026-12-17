/** Purrojection's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { type Puzzle, puzzleProblem, views } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The fort is the answer; its shadows are what the player sees. */
export function contentKeys(p: Puzzle): ContentKeys {
  const v = views(p.fort.flat());
  return {
    answer: p.fort.map((r) => r.join("")).join(" "),
    options: [`front ${v.front.join("")} side ${v.side.join("")} top ${v.footprint.map(Number).join("")} total ${v.total}`],
  };
}
