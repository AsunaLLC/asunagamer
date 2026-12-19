/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots play the real rules on the level library plus generated rooms (which
 * pass `qualityProblems`, like every real room).
 *
 * - random: looks from random tiles, then checks a random hiding.
 * - guesser: never looks; checks a random hiding (skips the mechanic).
 * - unplanned: looks from random tiles, then checks a hiding that fits.
 * - naive: looks from the tiles that see the most cushions, in that order,
 *   without adapting to what it learned (the "stand somewhere open" instinct).
 * - halves: the Cat Scan instinct. Each look is the tile that shades closest
 *   to half of the cushions still in play, with perfect tracking.
 * - typical: a decent person. Looks from any tile that still tells the
 *   hidings it believes apart, chosen at random; remembers what every look of
 *   0 or 2 cleared but only the latest two looks that saw one cat.
 * - careful: the typical player with perfect memory of every hiding that
 *   fits. No person can enumerate 80 hidings, so this is an upper bound.
 * - strong: plays for the best score, never risking a loss (exact minimax).
 *
 * The rules this settled on: one check (a wrong check ends the game), so
 * guessing never pays; tries are par + 1; 12-14 cushions (66-91 hidings).
 * With two checks or 8-11 cushions the careful bot made par 80-90% of the
 * time, and the quality gate keeps only rooms where unplanned looks miss par.
 */
import { describe, expect, it } from "vitest";
import levels from "../../../content/levels/nap-spotter.json";
import { BOTS, play } from "./bots";
import { generate } from "./generate";
import { boardOf, type Puzzle } from "./logic";
const ROOMS = 60;
const PLAYS = 4;

const library = levels.levels.map((l) => l.puzzle as Puzzle);

function table(puzzles: Puzzle[]) {
  return Object.fromEntries(
    Object.entries(BOTS).map(([name, bot]) => {
      const results = puzzles.flatMap((p, i) => Array.from({ length: PLAYS }, (_, k) => play(p, bot, i * PLAYS + k + 1)));
      const pct = (n: number) => Math.round((n / results.length) * 1000) / 10;
      const won = results.filter((x) => x.outcome === "won");
      const tries = won.map((x) => x.tries).sort((a, b) => a - b);
      return [
        name,
        {
          win: pct(won.length),
          purrfect: pct(won.filter((x) => x.perfect).length),
          cleared: pct(won.filter((x) => !x.perfect).length),
          medianTries: tries[Math.floor(tries.length / 2)] ?? 0,
        },
      ];
    }),
  );
}

describe("difficulty", () => {
  const rooms = generate(ROOMS, 11);
  const t = table([...library, ...rooms]);
  console.table(t);
  const pars = [...library, ...rooms].map((p) => boardOf(p).par);
  console.log(`par: ${[6, 7, 8].map((n) => `${n}: ${pars.filter((x) => x === n).length}`).join(", ")}`);
  for (const [i, p] of library.entries()) console.log(`level l${i + 1}`, JSON.stringify(table([p])));

  it("random looks rarely win", () => expect(t.random!.win).toBeLessThanOrEqual(5));
  it("guessing without looking almost never wins", () => expect(t.guesser!.win).toBeLessThanOrEqual(5));
  it("the naive heuristic often fails", () => expect(t.naive!.win).toBeLessThanOrEqual(40));
  it("skipping the looks is far worse than planning them", () => expect(t.strong!.win - t.guesser!.win).toBeGreaterThanOrEqual(25));
  it("shading half the cushions rarely makes par (the Cat Scan lesson)", () => expect(t.strong!.purrfect - t.halves!.purrfect).toBeGreaterThanOrEqual(25));
  it("a typical player wins 40-70%, rarely Purrfect", () => {
    expect(t.typical!.win).toBeGreaterThanOrEqual(40);
    expect(t.typical!.win).toBeLessThanOrEqual(70);
    expect(t.typical!.purrfect).toBeLessThan(t.typical!.win / 2);
  });
  it("even perfect memory without planning misses par often", () => expect(t.careful!.purrfect).toBeLessThanOrEqual(60));
  it("the strong player always wins, at par", () => {
    expect(t.strong!.win).toBeGreaterThanOrEqual(95);
    expect(t.strong!.purrfect).toBeGreaterThanOrEqual(95);
  });
});
