import "@purrhaps/play/style.css";
import { course, field } from "@purrhaps/play/course";
import { PALETTE as colors } from "@purrhaps/theme";
import { INTRO } from "./demo";
import { BOARD, bounce, initial, scoreOf, WIN_AT } from "./logic";
import "./style.css";
import { drawTable, renderReview } from "./view";

const total = BOARD.prints.length;

course(1, {
  label: `${total} paw prints. Bank your yarn ball off the walls to hit ${WIN_AT} or more.`,
  action: "Launch",
  intro: INTRO,
  initial: () => initial(),
  simulate: (ball, shot, capture) => bounce(ball, shot, capture),
  title: () => `Hit ${WIN_AT} of ${total} paws`,
  hint: "Tap to aim. More power means more bounces.",
  won: (ball) => scoreOf(ball.hits.size).outcome === "won",
  result: (ball) => scoreOf(ball.hits.size),
  review: (container, ball) => renderReview(container, BOARD, ball),
  draw(ctx, ball, shot) {
    field(ctx, colors.paper);
    drawTable(ctx, BOARD, ball, shot);
  },
});
