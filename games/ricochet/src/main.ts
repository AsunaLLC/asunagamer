import "@purrhaps/play/style.css";
import { type Course, course, field } from "@purrhaps/play/course";
import { PALETTE as colors } from "@purrhaps/theme";
import { layoutOf, parsePuzzle } from "./content";
import { INTRO } from "./demo";
import { type Ball, bounce, initial, scoreOf, THICK_FELT, WIN_AT } from "./logic";
import "./style.css";
import { drawTable, renderReview } from "./view";

course(1, parsePuzzle, (puzzle): Course<Ball> => {
  const board = layoutOf(puzzle);
  const total = board.prints.length;
  return {
    label: `Table with ${total} paw prints. Bounce the ball off the walls to hit ${WIN_AT} or more.`,
    action: "Launch",
    initial: () => initial(board),
    simulate: (ball, shot, capture) => bounce(ball, shot, capture, board),
    title: () => `Hit ${WIN_AT} of ${total} prints`,
    hint: (board.friction ?? 0) >= THICK_FELT
      ? "Thick felt: the ball stops sooner."
      : "Tap or drag to aim, set power, then Launch.",
    won: (ball) => scoreOf(ball.hits.size, total).outcome === "won",
    result: (ball) => scoreOf(ball.hits.size, total),
    review: (container, ball) => renderReview(container, board, ball),
    draw(ctx, ball, shot) {
      field(ctx, colors.paper);
      drawTable(ctx, board, ball, shot);
    },
  };
}, { intro: INTRO });
