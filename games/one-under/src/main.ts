import "@purrhaps/play/style.css";
import { course } from "@purrhaps/play/course";
import { INTRO } from "./demo";
import { COURSE, MAX_STROKES, PAR, putt, result, roundOf, scorecard, tee } from "./logic";
import "./style.css";
import { drawCourse, scorecardView } from "./view";

course(MAX_STROKES, {
  label: "Golf course with three yarn bumpers and a cup at the top",
  action: "Putt",
  intro: INTRO,
  initial: tee,
  simulate: putt,
  title: (_, used) => `Par ${PAR} · Stroke ${used + 1}`,
  hint: "Bank off a rail to dodge the yarn.",
  won: (ball) => ball.sunk,
  result: (ball) => result(roundOf(ball)),
  review: (container, ball) => container.append(scorecardView(scorecard(ball))),
  draw: (ctx, ball, shot) => drawCourse(ctx, COURSE, ball, shot),
});
