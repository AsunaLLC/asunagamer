/** Ricochet's pieces, drawn on a canvas in table units. Shared by the game and its demo. */
import { disc } from "@purrhaps/play/aim";
import { drawBall } from "@purrhaps/play/course";
import type { Point, Shot } from "@purrhaps/play/motion";
import { PALETTE as colors, PAW_SVG } from "@purrhaps/theme";
import { BALL_RADIUS, type Ball, type Layout } from "./logic";

type Context = CanvasRenderingContext2D;
export type Mark = "open" | "next" | "hit" | "missed";

/** A numbered paw print: toes on top, its number in the pad. */
export function drawPrint(ctx: Context, p: Point, mark: Mark, n: number) {
  // Not colour alone: the next print wears a thick dark-purple ring, a lit one a thin ink ring.
  if (mark === "next" || mark === "hit") {
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, mark === "next" ? 24 : 22.5, 0, 2 * Math.PI);
    ctx.strokeStyle = mark === "next" ? colors.purpleDark : colors.ink;
    ctx.lineWidth = mark === "next" ? 5 : 2.5;
    ctx.stroke();
    ctx.restore();
  }
  disc(ctx, p, 19, colors.ink);
  disc(ctx, p, 16.5, mark === "hit" ? colors.purple : mark === "missed" ? colors.lilac : colors.tangerine);
  const ink = mark === "hit" ? colors.paper : mark === "missed" ? colors.muted : colors.ink;
  for (const x of [-9, -3.5, 3.5, 9]) {
    disc(ctx, { x: p.x + x, y: p.y - (Math.abs(x) < 5 ? 12.5 : 9.5) }, 1.8, ink);
  }
  ctx.save();
  ctx.fillStyle = ink;
  ctx.font = `900 ${n > 9 ? 17 : 20}px Nunito, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(n), p.x, p.y + 4);
  ctx.restore();
}

/** One shot's path. Earlier shots fade so the latest reads first. */
function drawThread(ctx: Context, path: readonly Point[], faded: boolean) {
  const [first, ...rest] = path;
  if (!first || rest.length === 0) return;
  ctx.save();
  ctx.globalAlpha = faded ? .4 : 1;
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

function drawBallFace(ctx: Context, p: Point) {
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

/**
 * Prints, every shot's path and the ball. Prints light in number order: the
 * next one wears a dark-purple ring, lit ones an ink ring. Once the game is `done`, unlit prints show as missed.
 */
export function drawTable(ctx: Context, layout: Layout, ball: Ball, shot: Shot | null, done = false) {
  ball.paths.forEach((path, i) => drawThread(ctx, path, i < ball.paths.length - 1));
  if (ball.paths.length) drawLaunchSpot(ctx, layout.start);
  for (const [i, p] of layout.prints.entries()) {
    const mark = i < ball.lit ? "hit" : done ? "missed" : i === ball.lit ? "next" : "open";
    drawPrint(ctx, p, mark, i + 1);
  }
  drawBall(ctx, ball, shot);
  drawBallFace(ctx, ball);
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

/**
 * The finished board's legend and per-shot counts, plus a button that swaps
 * the table between your shots and Mewtex's full-clear route.
 */
export function renderReview(container: HTMLElement, layout: Layout, ball: Ball, onToggle: (route: boolean) => void) {
  const legend = document.createElement("p");
  legend.className = "ricochet-legend";
  legend.append(
    key("hit", `${ball.lit} hit`),
    key("missed", `${layout.prints.length - ball.lit} missed`),
    key("thread", `${ball.walls} ${ball.walls === 1 ? "bounce" : "bounces"}`),
  );
  const shots = document.createElement("p");
  shots.className = "ricochet-shots";
  shots.textContent = `Prints per shot: ${ball.perShot.join(", ")}`;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "ricochet-route";
  let route = false;
  const label = () => {
    toggle.textContent = route ? "Show my shots" : "Show Mewtex's route";
    toggle.setAttribute("aria-pressed", String(route));
  };
  toggle.addEventListener("click", () => {
    route = !route;
    label();
    onToggle(route);
  });
  label();
  container.append(legend, shots, toggle);
}
