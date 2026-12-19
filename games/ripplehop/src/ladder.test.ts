import { botRuns, describeLadder, seeded } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/ripplehop.json";
import { parsePuzzle } from "./content";
import { apply, boardOf, FAR, type Move, moveProblem, MOVES, play, type Puzzle, resultOf, SPARE_BEATS, START, type State, target } from "./logic";
import { type Bot, playPuzzle, randomBot, strongBot } from "./sim";
import pkg from "../package.json";

const MAX_TRIES = pkg.purrhaps.maxTries;
const levels: Puzzle[] = playtest.levels.map((l) => parsePuzzle(l.puzzle));
/** The last level: the only one with a route home at every length up to the budget. */
const P = levels[2]!;
const B = boardOf(P);

/** Some route home that takes exactly `beats` beats (layered search). */
function routeOfLength(beats: number): Move[] {
  let layer = new Map<string, { cat: typeof START; route: Move[] }>([["s", { cat: START, route: [] }]]);
  for (let t = 0; t < beats - 1; t++) {
    const next = new Map<string, { cat: typeof START; route: Move[] }>();
    for (const { cat, route } of layer.values()) {
      for (const m of MOVES) {
        if (moveProblem(B, cat, m) !== null) continue;
        const n = apply(B, cat, m);
        if (n.pos !== FAR) next.set(`${n.pos}|${n.got}`, { cat: n, route: [...route, m] });
      }
    }
    layer = next;
  }
  for (const { cat, route } of layer.values()) if (moveProblem(B, cat, "U") === null && target(B, cat.pos, "U") === FAR) return [...route, "U"];
  throw new Error(`no ${beats}-beat route`);
}

/** `lost` runs that splash from waiting on the near bank, then a run home in par + `over` beats (none past the last try). */
const run = (lost: number, over?: number) => {
  let s: State = { runs: [], current: [] };
  const go = (m: Move) => {
    const next = play(B, s, m, MAX_TRIES);
    if (next.problem !== null) throw new Error(`move ${m} refused: ${next.problem}`);
    s = next.state;
  };
  for (let i = 0; i < Math.min(lost, MAX_TRIES); i++) while (s.runs.length === i) go("W");
  if (over !== undefined && lost < MAX_TRIES) for (const m of routeOfLength(P.par + over)) go(m);
  return resultOf(B, s, MAX_TRIES)!;
};
const bot = (b: Bot, seed: number, puzzle = P) => {
  const x = playPuzzle(puzzle, b, seeded(seed), MAX_TRIES);
  return { outcome: x.won ? ("won" as const) : ("lost" as const), score: x.score, perfect: x.perfect };
};

describeLadder("Ripplehop", () => ({
  blank: run(MAX_TRIES),
  // Random hops (any allowed move, waits included) on a random level, every run.
  chance: botRuns(300, (r) => {
    const x = playPuzzle(levels[Math.floor(r() * levels.length)]!, randomBot, r, MAX_TRIES);
    return { outcome: x.won ? ("won" as const) : ("lost" as const), score: x.score, perfect: x.perfect };
  }),
  scrape: [run(0, SPARE_BEATS), run(MAX_TRIES - 1, SPARE_BEATS)],
  solid: [run(0, 1), run(1, 2)],
  perfect: [run(0, 0), run(2, 0), ...levels.map((l) => bot(strongBot, 1, l))],
  steps: [run(MAX_TRIES), run(0, 3), run(0, 2), run(0, 1), run(0, 0)],
}));
