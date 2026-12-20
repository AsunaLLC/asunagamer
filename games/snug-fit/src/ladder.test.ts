import { botRuns, describeLadder } from "@purrhaps/play/testing";
import library from "../../../content/levels/snug-fit.json";
import { botResult, boardOf, lift, newState, place, type Puzzle, resultOf, type State, turn } from "./logic";
import { randomBot } from "./sim";
import { solve } from "./solver";

const boards = library.levels.map((l) => boardOf(l.puzzle as Puzzle));
const B = boards[1]!;
const answer = solve(B, 1)[0]!;
const first = answer[0]!;

function turnedRight(s: State): State {
  for (const p of answer) while (s.turns[p.piece] !== p.turn) s = turn(B, s, p.piece)!;
  return s;
}

/** Put the first piece down and take it back off `wasted` times (a move each), then fill the bed. */
function play(wasted: number) {
  let s = turnedRight(newState(B));
  for (let i = 0; i < wasted; i++) s = lift(B, place(B, s, first.piece, first.spot)!, first.piece)!;
  for (const p of answer) s = place(B, s, p.piece, p.spot)!;
  return resultOf(B, s)!;
}

/** Shuffles one piece on and off until random play would have done as well, then fills the bed. */
const blank = () => play(B.knock);

describeLadder("Purrcel", () => ({
  blank: blank(),
  // Random pieces, at random turns, anywhere they fit, until the bed fills or the score hits 0.
  chance: botRuns(150, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    return botResult(board, randomBot(board, r));
  }),
  // One move short of the Knocked-off line.
  scrape: play(B.knock - B.par - 1),
  solid: play(1),
  perfect: play(0),
  steps: [blank(), play(B.knock - B.par - 1), play(B.par), play(2), play(1), play(0)],
}));
