/** Drawing shared by the course, its how-to-play demo and the scorecard. */
import { el } from "@purrhaps/game-kit";
import { disc, line } from "@purrhaps/play/aim";
import { distance, type Point, type Shot } from "@purrhaps/play/motion";
import { PALETTE as colors, PAW_SVG } from "@purrhaps/theme";
import { type Ball, type Layout, MAX_STROKES, type Scorecard } from "./logic";

type Context = CanvasRenderingContext2D;

/** The rail frame, felt and mowing stripes. Matches `field()` from @purrhaps/play for the real course. */
function green(ctx: Context, { width, height }: Layout) {
  ctx.clearRect(-16, -16, width + 32, height + 32);
  ctx.fillStyle = colors.ink;
  ctx.beginPath();
  ctx.roundRect(-16, -16, width + 32, height + 32, 22);
  ctx.fill();
  ctx.fillStyle = colors.lilac;
  ctx.fillRect(0, 0, width, height);
  const tall = height >= width;
  const long = tall ? height : width;
  for (let i = 60; i < long; i += 60) {
    for (const side of [-8, (tall ? width : height) + 8]) disc(ctx, tall ? { x: side, y: i } : { x: i, y: side }, 2, colors.cream);
  }
  ctx.fillStyle = colors.paper;
  ctx.globalAlpha = .23;
  for (let i = 0; i < long; i += 80) {
    if (tall) ctx.fillRect(0, i, width, 40);
    else ctx.fillRect(i, 0, 40, height);
  }
  ctx.globalAlpha = 1;
}

function flag(ctx: Context, cup: Point) {
  disc(ctx, cup, 18, colors.paper);
  disc(ctx, cup, 15, colors.ink);
  const top = cup.y - 46;
  line(ctx, cup, { x: cup.x, y: top }, colors.ink, 3);
  ctx.beginPath();
  ctx.moveTo(cup.x, top);
  ctx.lineTo(cup.x + 34, top + 10);
  ctx.lineTo(cup.x, top + 20);
  ctx.closePath();
  ctx.fillStyle = colors.tangerine;
  ctx.fill();
  ctx.stroke();
}

function yarnBall(ctx: Context, obstacle: Layout["yarn"][number]) {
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

function aimLine(ctx: Context, layout: Layout, from: Point, shot: Shot) {
  const length = 48 + shot.power * .9;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, layout.width, layout.height);
  ctx.clip();
  ctx.setLineDash([6, 5]);
  line(ctx, from, { x: from.x + length * Math.cos(shot.angle), y: from.y + length * Math.sin(shot.angle) }, colors.ink, 3);
  ctx.restore();
}

/** Earlier resting spots, so a finished round reads straight off the green. */
function marks(ctx: Context, ball: Ball) {
  ctx.globalAlpha = .45;
  for (const stop of ball.stops) {
    if (distance(stop, ball) < 1) continue;
    disc(ctx, stop, 5, colors.ink);
    disc(ctx, stop, 2.5, colors.paper);
  }
  ctx.globalAlpha = 1;
}

export function drawCourse(ctx: Context, layout: Layout, ball: Ball, shot: Shot | null) {
  green(ctx, layout);
  marks(ctx, ball);
  flag(ctx, layout.cup);
  for (const obstacle of layout.yarn) yarnBall(ctx, obstacle);
  if (ball.sunk) return;
  if (shot) aimLine(ctx, layout, ball, shot);
  disc(ctx, ball, 10, colors.ink);
  disc(ctx, ball, 7.5, colors.paper);
}

/** A canvas for `layout` with the same 16px rail margin the course uses. */
export function courseCanvas(layout: Layout, scale = 2) {
  const canvas = el("canvas");
  canvas.width = (layout.width + 32) * scale;
  canvas.height = (layout.height + 32) * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.translate(16, 16);
  return { canvas, ctx };
}

const FLAG_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><ellipse cx="12" cy="20.5" rx="7" ry="2.5" fill="${colors.ink}"/><path d="M12 20V3" stroke="${colors.ink}" stroke-width="2" stroke-linecap="round"/><path d="M12 3.5l8 3.5-8 3.5z" fill="${colors.paper}" stroke="${colors.ink}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

/** A one-hole golf card: a box per stroke, par marked, the leave after each stroke underneath. */
export function scorecardView(card: Scorecard): HTMLElement {
  const root = el("section", "ou-card");
  root.setAttribute("aria-label", `Scorecard: ${card.label}`);
  const head = root.appendChild(el("header", "ou-card-head"));
  head.appendChild(el("b", "", `Hole 1 · Par ${card.par}`));
  head.appendChild(el("span", `ou-card-topar${card.sunk ? "" : " missed"}`, card.toPar));
  const row = root.appendChild(el("ol", "ou-card-strokes"));
  row.setAttribute("aria-hidden", "true");
  for (let i = 0; i < MAX_STROKES; i++) {
    const leave = card.leaves[i];
    const used = i < card.strokes;
    const cell = row.appendChild(el("li", [used ? "used" : "", leave === null ? "cup" : "", i + 1 === card.par ? "par" : ""].join(" ").trim()));
    cell.appendChild(el("span", "ou-card-n", String(i + 1)));
    const mark = cell.appendChild(el("span", "ou-card-mark"));
    // Both are static constants: the theme's paw and the flag below.
    if (leave === null) mark.innerHTML = FLAG_SVG;
    else if (used) mark.innerHTML = PAW_SVG;
    cell.appendChild(el("small", "", leave === null ? "in" : leave === undefined ? "" : `${leave} ft`));
  }
  root.appendChild(el("p", "ou-card-label", card.label));
  return root;
}
