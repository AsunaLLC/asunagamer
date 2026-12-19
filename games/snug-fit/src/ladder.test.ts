import { botRuns, describeLadder } from "@purrhaps/play/testing";
import library from "../../../content/levels/snug-fit.json";
import { boardOf, lift, newState, place, type Puzzle, resultOf, type State, turn } from "./logic";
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

/** Never fills the bed: puts one piece down and takes it off until the moves run out. */
function blank() {
  let s = turnedRight(newState(B));
  while (s.log.length < B.allowed) {
    s = place(B, s, first.piece, first.spot)!;
    s = lift(B, s, first.piece) ?? s;
  }
  return resultOf(B, s)!;
}

describeLadder("Purrcel", () => ({
  blank: blank(),
  // Random pieces, at random turns, anywhere they fit, until the moves run out.
  chance: botRuns(150, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    return resultOf(board, randomBot(board, r))!;
  }),
  scrape: play(2),
  solid: play(1),
  perfect: play(0),
  steps: [blank(), play(2), play(1), play(0)],
}));
