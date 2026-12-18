import { botRuns, describeLadder } from "@purrhaps/play/testing";
import library from "../../../content/levels/contempurraries.json";
import { answerBoard, check, emptyBoard, type Puzzle, resultOf, scoreBoard, type State } from "./logic";
import { BOTS, makeBot, MAX_TRIES, play as botPlay } from "./sim";

const levels = (library.levels as { puzzle: Puzzle }[]).map((l) => l.puzzle);
const P = levels[0]!;
const total = (P.dots.length * (P.dots.length - 1)) / 2;

/** Wrong boards: the answer with two people swapped, where that changes the web. */
const wrong = (() => {
  const ans = answerBoard(P);
  const out: number[][] = [];
  for (let a = 0; a < ans.length; a++)
    for (let b = a + 1; b < ans.length; b++) {
      const w = [...ans];
      [w[a], w[b]] = [w[b]!, w[a]!];
      if (scoreBoard(P, w) < total) out.push(w);
    }
  return out;
})();

/** Wrong checks for the first `misses` tries, then the right web (or never, past the last try). */
function play(misses: number) {
  const boards = [...wrong.slice(0, Math.min(misses, MAX_TRIES)), ...(misses < MAX_TRIES ? [answerBoard(P)] : [])];
  const state = boards.reduce<State>((s, b) => check(P, { board: [...b], checks: s.checks }, MAX_TRIES), {
    board: emptyBoard(P.dots.length),
    checks: [],
  });
  return resultOf(P, state, MAX_TRIES)!;
}

describeLadder("Contempurraries", () => ({
  blank: play(MAX_TRIES),
  // Names on dots at random, never reading the count.
  chance: botRuns(300, (r) => {
    const puzzle = levels[Math.floor(r() * levels.length)]!;
    const run = botPlay(puzzle, makeBot(puzzle, BOTS.random, r), MAX_TRIES);
    return { outcome: run.won ? "won" : "lost", score: run.score, perfect: run.perfect };
  }),
  scrape: play(MAX_TRIES - 1),
  solid: [play(1), play(2)],
  perfect: play(0),
  steps: [play(4), play(3), play(2), play(1), play(0)],
}));
