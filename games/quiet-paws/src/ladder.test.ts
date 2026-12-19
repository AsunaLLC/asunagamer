import { botRuns, describeLadder } from "@purrhaps/play/testing";
import library from "../../../content/levels/quiet-paws.json";
import { type Board, boardOf, CHANCE_ACCURACY, type Puzzle, resultOf } from "./logic";
import { generate, MAX_TRIES, playOnce, randomBot, rng, routeWithin } from "./sim";

const boards = library.levels.map((l) => boardOf(l.puzzle as Puzzle));
const r = rng(3);

/** A route on `b` whose accuracy (par / total) is in lo..hi percent, or null. */
const within = (b: Board, lo: number, hi: number) => routeWithin(b, Math.ceil((100 * b.par) / hi), Math.floor((100 * b.par) / lo), r, 50_000);

const RANGES: [number, number][] = [[20, 30], [25, 35], [30, 40], [40, CHANCE_ACCURACY], [CHANCE_ACCURACY + 0.5, CHANCE_ACCURACY + 5], [52, 58], [60, 70], [70, 80], [80, 90], [85, 97]];
/** The scripted runs need a route at every accuracy step: the first generated floor that has them all. */
const B = (() => {
  const g = rng(42);
  for (;;) {
    const b = boardOf(generate(g, 7, 150));
    if (RANGES.every(([lo, hi]) => within(b, lo, hi))) return b;
  }
})();

function routeAt(lo: number, hi: number): number[] {
  const route = within(B, lo, hi);
  if (!route) throw new Error(`no route at ${lo}-${hi}%`);
  return route;
}
/** Three tries, the best of them at `lo..hi` percent (the quietest ends the game at once). */
function play(lo: number, hi: number) {
  const best = hi >= 100 ? B.best : routeAt(lo, hi);
  const loud = [routeAt(20, 30), routeAt(30, 40)];
  const tries = best === B.best ? [...loud, best] : [loud[0]!, best, loud[1]!];
  return resultOf({ tries: tries.slice(0, MAX_TRIES) }, B, MAX_TRIES)!;
}

describeLadder("Purrquet", () => ({
  blank: [play(25, 35), play(40, CHANCE_ACCURACY)],
  // Three routes wandered at random, on any level.
  chance: botRuns(300, (rand) => playOnce(boards[Math.floor(rand() * boards.length)]!, randomBot, rand).result),
  scrape: play(CHANCE_ACCURACY + 0.5, CHANCE_ACCURACY + 5),
  solid: [play(80, 90), play(85, 97)],
  perfect: play(100, 100),
  steps: [play(30, 40), play(52, 58), play(60, 70), play(70, 80), play(85, 97), play(100, 100)],
}));
