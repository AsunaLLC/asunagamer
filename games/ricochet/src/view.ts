/** Ricochet's pieces, drawn on a canvas in table units. Shared by the game and its demo. */
import { disc } from "@purrhaps/play/aim";
import { drawBall } from "@purrhaps/play/course";
import type { Point, Shot } from "@purrhaps/play/motion";
import { PALETTE as colors, PAW_SVG } from "@purrhaps/theme";
import { BALL_RADIUS, type Ball, type Layout } from "./logic";

type Context = CanvasRenderingContext2D;
export type Mark = "open" | "hit" | "missed";

export function drawPrint(ctx: Context, p: Point, mark: Mark) {
  disc(ctx, p, 19, colors.ink);
  disc(ctx, p, 16.5, mark === "hit" ? colors.purple : mark === "missed" ? colors.lilac : colors.tangerine);
  const ink = mark === "hit" ? colors.paper : mark === "missed" ? colors.muted : colors.ink;
  disc(ctx, { x: p.x, y: p.y + 4 }, 6, ink);
  for (const x of [-8, -3, 3, 8]) {
    disc(ctx, { x: p.x + x, y: p.y - (Math.abs(x) === 3 ? 7 : 3) }, 2.6, ink);
  }
}

/** The yarn the ball unspools as it rolls. */
function drawThread(ctx: Context, path: readonly Point[]) {
  const [first, ...rest] = path;
  if (!first || rest.length === 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (const p of rest) ctx.lineTo(p.x, p.y);
  ctx.strokeStyle = colors.pink;
  ctx.lineWidth = 4;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

function drawLaunchSpot(ctx: Context, p: Point) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y, BALL_RADIUS + 3, 0, 2 * Math.PI);
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawYarn(ctx: Context, p: Point) {
  disc(ctx, p, BALL_RADIUS - 2.5, colors.pink);
  ctx.save();
  ctx.strokeStyle = colors.paper;
  ctx.lineWidth = 1.4;
  for (const [dx, dy, r] of [[-5, -3, 6], [4, 4, 5]] as const) {
    ctx.beginPath();
    ctx.arc(p.x + dx, p.y + dy, r, -.4 * Math.PI, .6 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

/** True once the ball has been launched and has come to rest. */
export function settled(ball: Ball) {
  return ball.path.length > 0 && !ball.vx && !ball.vy;
}

/** Prints, the thread so far and the ball. Once it settles, unlit prints show as missed. */
export function drawTable(ctx: Context, layout: Layout, ball: Ball, shot: Shot | null) {
  const done = settled(ball);
  drawThread(ctx, ball.path);
  if (ball.path.length) drawLaunchSpot(ctx, layout.start);
  for (const [i, p] of layout.prints.entries()) {
    drawPrint(ctx, p, ball.hits.has(i) ? "hit" : done ? "missed" : "open");
  }
  drawBall(ctx, ball, shot);
  drawYarn(ctx, ball);
}

function key(kind: "hit" | "missed" | "thread", text: string) {
  const item = document.createElement("span");
  item.className = `ricochet-key ${kind}`;
  const swatch = item.appendChild(document.createElement("span"));
  swatch.className = "ricochet-swatch";
  swatch.setAttribute("aria-hidden", "true");
  if (kind !== "thread") swatch.innerHTML = PAW_SVG; // static SVG from the theme
  item.append(text);
  return item;
}

/** The finished board's legend: how many prints were hit and missed, and how often the ball bounced. */
export function renderReview(container: HTMLElement, layout: Layout, ball: Ball) {
  const hits = ball.hits.size;
  const legend = document.createElement("p");
  legend.className = "ricochet-legend";
  legend.append(
    key("hit", `${hits} hit`),
    key("missed", `${layout.prints.length - hits} missed`),
    key("thread", `${ball.walls} ${ball.walls === 1 ? "bounce" : "bounces"}`),
  );
  container.append(legend);
}
