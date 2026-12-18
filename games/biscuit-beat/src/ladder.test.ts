import { botRuns, describeLadder, seeded } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/biscuit-beat.json";
import { parsePuzzle } from "./content";
import { type Puzzle, resultOf } from "./logic";
import { type Bot, masherBot, naiveBot, play, player, randomBot } from "./sim";

const levels: Puzzle[] = playtest.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels[0]!;
const run = (bot: Bot, seed = 1, puzzle = P) => {
  const x = play(puzzle, bot, seeded(seed));
  return { outcome: x.won ? ("won" as const) : ("lost" as const), score: x.score, perfect: x.perfect };
};
/** Every print with the right paw, `late` ms off the beat. */
const steady = (late: number) => run(player({ sigma: 0, flipErr: 0, bias: late }));

describeLadder("Biscuit Beat", () => ({
  blank: [resultOf(P, { v: 1, offsetMs: 0, sections: P.sections.map(() => []) })!, run(masherBot), run(naiveBot)],
  // Blind play: random taps, every beat, or mashing both paws, on a random level.
  chance: botRuns(600, (r) => {
    const bot = [randomBot, naiveBot, masherBot][Math.floor(r() * 3)]!;
    const x = play(levels[Math.floor(r() * levels.length)]!, bot, r);
    return { outcome: x.won ? ("won" as const) : ("lost" as const), score: x.score, perfect: x.perfect };
  }),
  scrape: [steady(100), steady(60)],
  solid: [run(player({ sigma: 20, flipErr: 0 })), steady(30)],
  perfect: steady(0),
  steps: [steady(200), steady(120), steady(100), steady(70), steady(50), steady(30), steady(0)],
}));
