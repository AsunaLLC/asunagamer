import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/rule-breaker.json";
import { parsePuzzle } from "./content";
import { type Action, allTiles, isTestable, matches, type Puzzle, resultOf, type State } from "./logic";
import { play as botPlay, randomBot } from "./sim";

const MAX = 8;
const levels: Puzzle[] = playtest.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels[0]!;
const right = P.mystery.map((t) => matches(P.rule, t));
const wrong = right.map((v, i) => (i === 0 ? !v : v));
const tests = allTiles()
  .filter((tile) => isTestable(P, { actions: [] }, tile) === "ok")
  .map((tile): Action => ({ kind: "test", tile }));
const play = (testCount: number, wrongSorts: number, won = true) => {
  const state: State = {
    actions: [
      ...tests.slice(0, testCount),
      ...Array.from({ length: wrongSorts }, (): Action => ({ kind: "sort", verdicts: wrong })),
      ...(won ? [{ kind: "sort", verdicts: right } as Action] : []),
    ],
  };
  return resultOf(state, P, MAX);
};

describeLadder("Rule Breaker", () => ({
  blank: [play(MAX, 0, false), play(2, 2, false)],
  // Random tests and random sorts.
  chance: botRuns(400, (r) => {
    const run = botPlay(levels[Math.floor(r() * levels.length)]!, randomBot, r, MAX);
    return { outcome: run.won ? ("won" as const) : ("lost" as const), score: run.score, perfect: run.perfect };
  }),
  scrape: [play(MAX - 1, 0), play(1, 2)],
  solid: [play(3, 0), play(4, 0)],
  perfect: [play(0, 0), play(2, 0)],
  steps: [play(MAX, 0, false), play(7, 0), play(5, 0), play(3, 0), play(2, 0)],
}));
