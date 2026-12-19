import { grade } from "@purrhaps/play/grade";
import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/six-degrees.json";
import { parsePuzzle } from "./content";
import { apply, fresh, type Move, options, type Play, type Puzzle, scoreOf, shortest, status } from "./logic";
import { BOTS } from "./sim";

const levels: Puzzle[] = playtest.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels[0]!;
const best = shortest(P);
const finish = (p: Puzzle, play: Play) => grade(scoreOf(p, play));
/** `detours` wrong picks, each undone, then the shortest trail (if picks are left). */
const play = (detours: number) => {
  let s = fresh();
  for (let i = 0; i < detours && status(P, s) === "playing"; i++) {
    const wrong = options(P, s.trail).find((m) => m !== best[s.trail.length]);
    s = apply(P, s, wrong ?? null);
    if (status(P, s) === "playing") s = apply(P, s, null);
  }
  for (const m of best) if (status(P, s) === "playing") s = apply(P, s, m as Move);
  return finish(P, s);
};

describeLadder("Six Degrees", () => ({
  blank: play(5),
  // Any legal move, a pick or an undo, uniformly.
  chance: botRuns(500, (r) => {
    const p = levels[Math.floor(r() * levels.length)]!;
    const next = BOTS.random!(p, r);
    let s = fresh();
    while (status(p, s) === "playing") s = apply(p, s, next(s));
    return finish(p, s);
  }),
  scrape: play(1),
  solid: play(0),
  perfect: play(0),
  steps: [play(5), play(1), play(0)],
}));
