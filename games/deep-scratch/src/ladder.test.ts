import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/deep-scratch.json";
import { parsePuzzle } from "./content";
import { buildLookup, judge, pointsTable, pounceFor, type Puzzle, type State, statusOf, summarize } from "./logic";
import { grade } from "@purrhaps/play/grade";

const MAX = 8;
const levels: Puzzle[] = playtest.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels[0]!;
const wrongs = P.others.filter((o) => o.costly).map((o) => o.name);
const byViews = P.answers.map((a, i) => ({ name: a.name, points: pointsTable(P)[i]! })).sort((a, b) => b.points - a.points);

function play(p: Puzzle, names: readonly string[]) {
  const table = buildLookup(p);
  const state: State = { pounces: [] };
  for (const name of names) {
    if (statusOf(state, p, MAX) !== "playing") break;
    const pounce = pounceFor(judge(state, p, table, name));
    if (pounce) state.pounces.push(pounce);
  }
  const s = summarize(state, p, MAX);
  return grade({ score: s.score, perfect: s.perfect });
}
const fill = (names: string[]) => [...names, ...wrongs, ...wrongs];
const deep = byViews.slice(0, P.picks).map((a) => a.name);
const famous = [...byViews].reverse().map((a) => a.name);

describeLadder("Deep Scratch", () => ({
  blank: play(P, fill([])),
  // Typing blind: random letters never name an answer.
  chance: botRuns(200, (r) => {
    const p = levels[Math.floor(r() * levels.length)]!;
    const word = () => Array.from({ length: 4 + Math.floor(r() * 6) }, () => String.fromCharCode(97 + Math.floor(r() * 26))).join("");
    return play(p, Array.from({ length: 40 }, word));
  }),
  scrape: play(P, fill(famous.slice(0, 1))),
  solid: play(P, [...deep.slice(0, P.picks - 2), ...famous.slice(0, 2)]),
  perfect: play(P, deep),
  steps: [play(P, fill([])), play(P, fill(famous.slice(0, 1))), play(P, fill(famous.slice(0, 3))), play(P, [...deep.slice(0, P.picks - 2), ...famous.slice(0, 2)]), play(P, deep)],
}));
