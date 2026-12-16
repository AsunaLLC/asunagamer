import "@purrhaps/play/style.css";
import { disc } from "@purrhaps/play/aim";
import { course, drawBall, field } from "@purrhaps/play/course";
import { PALETTE as colors } from "@purrhaps/theme";
import { bounce, initial, prints } from "./logic";

course(1, {
  label: "Twelve paw targets. Bank off the walls to hit five or more.",
  action: "Launch",
  initial,
  simulate: bounce,
  title: () => "One ball · Hit 5 paws",
  hint: "Tap to aim. More power means more bounces.",
  won: (ball) => ball.hits.size >= 5,
  score: (ball) => `${ball.hits.size}/${prints.length} paws`,
  draw(ctx, ball, shot) {
    field(ctx, colors.paper);
    for (const [i, p] of prints.entries()) {
      const hit = ball.hits.has(i);
      disc(ctx, p, 19, colors.ink);
      disc(ctx, p, 16.5, hit ? colors.purple : colors.tangerine);
      const ink = hit ? colors.paper : colors.ink;
      disc(ctx, { x: p.x, y: p.y + 4 }, 6, ink);
      for (const x of [-8, -3, 3, 8]) {
        disc(ctx, { x: p.x + x, y: p.y - (Math.abs(x) === 3 ? 7 : 3) }, 2.6, ink);
      }
    }
    drawBall(ctx, ball, shot);
  },
});
