import { botRuns, describeLadder } from "@purrhaps/play/testing";
import levels from "../../../content/levels/tailtuck.json";
import { parsePuzzle } from "./content";
import { boardOf, check, resultOf, type State } from "./logic";
import { randomBot } from "./sim/bots";
import { crossesGap, type Span } from "./text";

const LEVELS = levels.levels.map((l) => parsePuzzle(l.puzzle));
const P = LEVELS[0]!;
const board = boardOf(P);
const words = board.hidden.map((h) => h.span);

/** Runs that cross a gap but are no hidden word: each one costs a life. */
const misses: Span[] = [];
for (let s = 0; misses.length < 4; s++) {
  const span: Span = [s, s + 5];
  if (crossesGap(board.letters, span) && !board.hidden.some((h) => h.span[0] < span[1] && span[0] < h.span[1])) misses.push(span);
}

/** Find the first `found` words, then miss until the hunt ends. */
function play(found: number) {
  const spans = [...words.slice(0, found), ...(found < words.length ? misses : [])];
  const state = spans.reduce<State>((s, span) => check(s, span), { checks: [] });
  return resultOf(state, board)!;
}

describeLadder("Tailtuck", () => ({
  blank: play(0),
  // Uniformly random legal runs (4 to 8 letters across a gap) on every level.
  chance: botRuns(300, (r) => {
    const run = randomBot(LEVELS[Math.floor(r() * LEVELS.length)]!, r);
    return { outcome: run.won ? "won" : "lost", score: run.score, perfect: run.perfect };
  }),
  scrape: play(1),
  solid: [play(4), play(5)],
  perfect: play(6),
  steps: [0, 1, 2, 3, 4, 5, 6].map(play),
}));
