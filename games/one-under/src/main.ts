import "@purrhaps/play/style.css";
import { disc, line } from "@purrhaps/play/aim";
import { course, drawBall, field } from "@purrhaps/play/course";
import { PALETTE as colors } from "@purrhaps/theme";
import { cup, putt, tee, yarn } from "./logic";

course(6, {
  label: "Golf course with three yarn bumpers and a cup at the top",
  action: "Putt",
  initial: tee,
  simulate: putt,
  title: (_, used) => `Par 3 · Stroke ${used + 1}`,
  hint: "Aim for the flag. Bank off a rail to dodge the yarn.",
  won: (ball) => ball.sunk,
  score: (ball, used) => !ball.sunk ? "Missed in 6" : used === 1 ? "Hole in one!" : `${used} strokes`,
  draw(ctx, ball, shot) {
    field(ctx, colors.lilac);
    ctx.fillStyle = colors.paper;
    ctx.globalAlpha = .23;
    for (let y = 0; y < 480; y += 80) ctx.fillRect(0, y, 300, 40);
    ctx.globalAlpha = 1;
    disc(ctx, cup, 18, colors.paper);
    disc(ctx, cup, 15, colors.ink);
    line(ctx, cup, { x: cup.x, y: 10 }, colors.ink, 3);
    ctx.beginPath();
    ctx.moveTo(cup.x, 10);
    ctx.lineTo(cup.x + 34, 20);
    ctx.lineTo(cup.x, 30);
    ctx.closePath();
    ctx.fillStyle = colors.tangerine;
    ctx.fill();
    ctx.stroke();
    for (const obstacle of yarn) {
      const { x, y, radius } = obstacle;
      disc(ctx, obstacle, radius, colors.ink);
      disc(ctx, obstacle, radius - 3, colors.pink);
      ctx.save();
      ctx.clip();
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.ellipse(x, y, radius * .55 + i * 5, radius * 1.3, .65, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (!ball.sunk) drawBall(ctx, ball, shot);
  },
});
