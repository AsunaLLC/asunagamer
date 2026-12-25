import { botRuns, describeLadder } from "@purrhaps/play/testing";
import library from "../../../content/levels/snug-fit.json";
import { boardOf, giveUp, lift, newState, place, type Puzzle, resultOf, type State, turn } from "./logic";
import { botResult, randomBot } from "./sim";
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

const asked = (s: State) => resultOf(B, giveUp(B, s))!;

describeLadder("Purrcel", () => ({
  openEnded: true,
  // Asking for the answer, at once or with a piece on the bed.
  blank: [asked(newState(B)), asked(place(B, turnedRight(newState(B)), first.piece, first.spot)!)],
  // Random pieces, at random turns, anywhere they fit, until the bed fills or 25 x par moves.
  chance: botRuns(150, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    return botResult(board, randomBot(board, r, undefined, 25));
  }),
  // Far more moves than it needs.
  scrape: [play(4 * B.par), play(500)],
  // Twice the fewest moves is still Good.
  solid: [play(2), play(B.par)],
  perfect: play(0),
  steps: [asked(newState(B)), play(500), play(4 * B.par), play(B.par), play(2), play(1), play(0)],
}));
