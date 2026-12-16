import "@purrhaps/play/style.css";
import { course, field } from "@purrhaps/play/course";
import { PALETTE as colors } from "@purrhaps/theme";
import { BOARD, bounce, initial, scoreOf, WIN_AT } from "./logic";
import { drawTable } from "./view";

const total = BOARD.prints.length;

course(1, {
  label: `${total} paw prints. Bank your yarn ball off the walls to hit ${WIN_AT} or more.`,
  action: "Launch",
  initial: () => initial(),
  simulate: (ball, shot, capture) => bounce(ball, shot, capture),
  title: () => `One yarn ball · Hit ${WIN_AT} paws`,
  hint: "Tap to aim. More power means more bounces.",
  won: (ball) => scoreOf(ball.hits.size).outcome === "won",
  score: (ball) => `${scoreOf(ball.hits.size).scoreLabel} · pale ones were missed`,
  draw(ctx, ball, shot) {
    field(ctx, colors.paper);
    drawTable(ctx, BOARD, ball, shot);
  },
});
