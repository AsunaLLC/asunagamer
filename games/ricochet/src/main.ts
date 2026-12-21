import "@purrhaps/play/style.css";
import { type Context, type Course, course, field } from "@purrhaps/play/course";
import { playSound } from "@purrhaps/sdk/game";
import { PALETTE as colors } from "@purrhaps/theme";
import { layoutOf, parsePuzzle, shotOf } from "./content";
import { INTRO } from "./demo";
import { type Ball, bounce, initial, playAll, scoreOf, SHOTS, WIN_AT } from "./logic";
import "./style.css";
import { drawTable, renderReview } from "./view";

course(SHOTS, parsePuzzle, (puzzle): Course<Ball> => {
  const board = layoutOf(puzzle);
  const total = board.prints.length;
  const route = playAll(board, puzzle.route.map(shotOf));
  let showRoute = false;
  // What each shot did, spoken once it stops (the canvas can't say it). The shared hint speaks the final score.
  const spoken = document.body.appendChild(document.createElement("p"));
  spoken.className = "ricochet-sr";
  spoken.setAttribute("role", "status");
  let spokenAt = -1;
  const tellShot = (ball: Ball, used: number) => {
    if (spokenAt >= 0 && used > spokenAt) {
      const lit = ball.perShot[used - 1] ?? 0;
      const left = SHOTS - used;
      spoken.textContent = `Shot ${used}: ${lit} ${lit === 1 ? "print" : "prints"} lit, ${ball.lit} of ${total} so far. ${left} ${left === 1 ? "shot" : "shots"} left.`;
    }
    spokenAt = used;
  };
  const finished = (ball: Ball) => ball.lit === total || (ball.perShot.length === SHOTS && !ball.vx && !ball.vy);
  // Sounds follow what is drawn: a print lighting up, a bounce off the cushion.
  let heard: { lit: number; walls: number } | null = null;
  const listen = (ball: Ball) => {
    if (heard && ball.lit > heard.lit) playSound("correct");
    else if (heard && ball.walls > heard.walls) playSound("bounce");
    heard = { lit: ball.lit, walls: ball.walls };
  };
  const draw = (ctx: Context, ball: Ball, shot: Parameters<typeof drawTable>[3]) => {
    listen(ball);
    field(ctx, colors.paper);
    if (showRoute && finished(ball)) drawTable(ctx, board, route, null, true);
    else drawTable(ctx, board, ball, shot, finished(ball));
  };
  return {
    label: `Table with ${total} numbered paw prints. Hit them in number order with up to ${SHOTS} shots.`,
    action: "Launch",
    initial: () => initial(board),
    simulate: (ball, shot, capture) => bounce(ball, shot, capture, board),
    title: (ball, used) => {
      tellShot(ball, used);
      return `${SHOTS - used} ${SHOTS - used === 1 ? "shot" : "shots"} left`;
    },
    hint: `Hit the prints in number order. ${WIN_AT} clears it.`,
    // Ends the game early: every print is lit. Win or loss comes from `result`.
    won: (ball) => ball.lit === total,
    result: (ball) => scoreOf(ball.lit, total, ball.perShot),
    review: (container, ball) => renderReview(container, board, ball, (on) => {
      showRoute = on;
      const canvas = document.querySelector("main canvas");
      const ctx = canvas instanceof HTMLCanvasElement ? canvas.getContext("2d") : null;
      if (ctx) draw(ctx, ball, null);
    }),
    draw,
  };
}, { intro: INTRO });
