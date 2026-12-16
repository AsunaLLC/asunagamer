import "@purrhaps/play/style.css";
import { type Course, course } from "@purrhaps/play/course";
import { layoutOf, parsePuzzle } from "./content";
import { INTRO } from "./demo";
import { type Ball, MAX_STROKES, PAR, putt, result, roundOf, scorecard, tee } from "./logic";
import "./style.css";
import { drawCourse, scorecardView } from "./view";

course(MAX_STROKES, parsePuzzle, (puzzle): Course<Ball> => {
  const layout = layoutOf(puzzle);
  const bumpers = layout.yarn.length;
  return {
    label: `Golf course with ${bumpers} yarn ${bumpers === 1 ? "bumper" : "bumpers"} and a cup`,
    action: "Putt",
    initial: () => tee(layout),
    simulate: (ball, shot, capture) => putt(ball, shot, capture, layout),
    title: (_, used) => `Par ${PAR} · Stroke ${used + 1}`,
    hint: "Bank off a rail to dodge the yarn.",
    won: (ball) => ball.sunk,
    result: (ball) => result(roundOf(ball)),
    review: (container, ball) => container.append(scorecardView(scorecard(ball, layout))),
    draw: (ctx, ball, shot) => drawCourse(ctx, layout, ball, shot),
  };
}, { intro: INTRO });
