import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { kinOf, type Pick, type Puzzle, resultOf, type State, TRIES_PER_ROUND } from "./logic";
import { ALL_PAIRS, BOTS, play as botPlay } from "./sim";

const levels = Object.values(
  import.meta.glob<{ levels: { puzzle: Puzzle }[] }>("../../../content/levels/littermates.json", { eager: true, import: "default" }),
)[0]!.levels.map((l) => l.puzzle);
const P = levels[0]!;

/** Miss `misses[i]` times in round i (3 = the round got away), then find the pair. */
function play(misses: number[]) {
  const picks: Pick[] = [];
  P.rounds.forEach((round, i) => {
    const kin = kinOf(round);
    const wrong = ALL_PAIRS.filter((p) => p[0] !== kin[0] || p[1] !== kin[1]);
    const m = misses[i] ?? TRIES_PER_ROUND;
    picks.push(...wrong.slice(0, m).map((p): Pick => [p[0], p[1]]));
    if (m < TRIES_PER_ROUND) picks.push(kin);
  });
  const state: State = { picks, advanced: P.rounds.length };
  return resultOf(state, P);
}

describeLadder("Littermates", () => ({
  blank: [play([3, 3, 3, 3, 3, 3]), play([2, 2, 2, 2, 2, 2])],
  chance: botRuns(500, (rand) => {
    const run = botPlay({ puzzle: levels[Math.floor(rand() * levels.length)]!, lures: [] }, BOTS.random, rand);
    return { outcome: run.won ? "won" : "lost", score: run.score, perfect: run.perfect };
  }),
  scrape: play([0, 0, 0, 2, 2, 3]),
  solid: [play([0, 0, 0, 0, 1, 2]), play([0, 0, 0, 0, 0, 3])],
  perfect: play([0, 0, 0, 0, 0, 0]),
  steps: [play([3, 3, 3, 3, 3, 3]), play([0, 3, 3, 3, 3, 3]), play([0, 0, 3, 3, 3, 3]), play([0, 0, 0, 3, 3, 3]), play([0, 0, 0, 0, 3, 3]), play([0, 0, 0, 0, 1, 3]), play([0, 0, 0, 0, 0, 1]), play([0, 0, 0, 0, 0, 0])],
}));
