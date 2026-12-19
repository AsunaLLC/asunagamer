import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/purrtent-pending.json";
import pkg from "../package.json";
import { parsePuzzle } from "./content";
import { choicesOf, type Puzzle, resultOf, type Run, type State, statusOf } from "./logic";
import { randomBot, rng } from "./sim";

const MAX = pkg.purrhaps.maxTries;
const levels: Puzzle[] = playtest.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels.find((l) => l.machines.length === 3)!;
const right = (machine: number): Run => ({ machine, links: [...P.machines[machine]!.chain] });
/** A layout that jams on its first part: the chain reversed, or rotated if that's the same. */
const wrong = (machine: number): Run => {
  const chain = P.machines[machine]!.chain;
  const other = choicesOf(P.machines[machine]!).filter((c) => c !== chain[0]);
  return { machine, links: [other[0]!, ...chain.slice(1)] };
};
/** Runs in order until the game ends; repeats are fine because the bot never checks. */
function play(runs: Run[]) {
  const state: State = { runs: [] };
  for (const run of runs) {
    if (statusOf(state, P, MAX) !== "playing") break;
    state.runs.push(run);
  }
  return resultOf(state, P, MAX)!;
}
const wrongs = (n: number, machine = 2) => Array.from({ length: n }, () => wrong(machine));

describeLadder("Purrtent Pending", () => ({
  blank: play(wrongs(20)),
  chance: botRuns(300, (r) => {
    const p = levels[Math.floor(r() * levels.length)]!;
    const bot = randomBot(p, rng(Math.floor(r() * 1e9)));
    const state: State = { runs: [] };
    while (statusOf(state, p, MAX) === "playing") state.runs.push(bot(p, state, rng(Math.floor(r() * 1e9))));
    return resultOf(state, p, MAX)!;
  }),
  scrape: play([right(0), right(1), ...wrongs(20)]),
  solid: play([right(0), wrong(1), right(1), right(2)]),
  perfect: play([right(0), right(1), right(2)]),
  steps: [play(wrongs(20)), play([right(0), right(1), ...wrongs(20)]), play([...wrongs(6), right(0), right(1), right(2)]), play([right(0), wrong(1), right(1), right(2)]), play([right(0), right(1), right(2)])],
}));
