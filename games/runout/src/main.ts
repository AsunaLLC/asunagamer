import "@purrhaps/play/style.css";
import { PALETTE as colors, pickLine } from "@purrhaps/theme";
import { start } from "@purrhaps/play";
import { aim, disc, line } from "@purrhaps/play/aim";
import { history, type Point, type Shot } from "@purrhaps/play/motion";
import { type Ball, limit, pockets, rack, radius, shoot, target } from "./logic";

type Context = CanvasRenderingContext2D;

function guide(ctx: Context, balls: Ball[], { angle, power }: Shot) {
  const cue = balls[0]!;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const along = (length: number) => ({ x: cue.x + dx * length, y: cue.y + dy * length });
  const railX = dx > 0 ? 300 - radius : radius;
  const railY = dy > 0 ? 480 - radius : radius;
  let length = Math.min(dx ? (railX - cue.x) / dx : Infinity, dy ? (railY - cue.y) / dy : Infinity);
  let hit: Ball | undefined;
  for (const b of balls.slice(1)) {
    if (b.sunk) continue;
    const lateral = (b.x - cue.x) * dy - (b.y - cue.y) * dx;
    const forward = (b.x - cue.x) * dx + (b.y - cue.y) * dy;
    if (forward <= 0 || Math.abs(lateral) > radius * 2) continue;
    const contact = forward - Math.sqrt(4 * radius ** 2 - lateral ** 2);
    if (contact < length) {
      length = contact;
      hit = b;
    }
  }
  line(ctx, cue, along(length), colors.paper);
  const tip = -16 - power * .24;
  line(ctx, along(tip), along(tip - 156), colors.tangerine, 5);
  line(ctx, along(tip), along(tip - 5), colors.pink, 5);
  if (!hit) return;
  const ghost = along(length);
  disc(ctx, ghost, radius, "#ffffff30");
  ctx.strokeStyle = "white";
  ctx.lineWidth = 1;
  ctx.stroke();
  const tipPoint = { x: hit.x + (hit.x - ghost.x) * 18, y: hit.y + (hit.y - ghost.y) * 18 };
  ctx.setLineDash([5, 5]);
  line(ctx, hit, tipPoint, hit === target(balls) ? colors.cream : colors.pink, 2);
  ctx.setLineDash([]);
}

function draw(ctx: Context, balls: Ball[], shot: Shot | null) {
  ctx.clearRect(-16, -16, 332, 512);
  ctx.fillStyle = colors.ink;
  ctx.beginPath();
  ctx.roundRect(-16, -16, 332, 512, 19);
  ctx.fill();
  ctx.fillStyle = colors.muted;
  ctx.fillRect(-6, -6, 312, 492);
  const felt = ctx.createRadialGradient(130, 185, 40, 150, 240, 320);
  felt.addColorStop(0, colors.purple);
  felt.addColorStop(1, colors.muted);
  ctx.fillStyle = felt;
  ctx.fillRect(0, 0, 300, 480);
  for (const x of [-11, 311]) {
    for (const y of [60, 120, 180, 300, 360, 420]) disc(ctx, { x, y }, 1.6, colors.tangerine);
  }
  for (const y of [-11, 491]) {
    for (const x of [75, 150, 225]) disc(ctx, { x, y }, 1.6, colors.tangerine);
  }
  for (const p of pockets) {
    const center = { x: p.x ? 297 : 3, y: p.y === 240 ? 240 : p.y ? 477 : 3 };
    disc(ctx, center, 18, colors.tangerine);
    disc(ctx, center, 16, colors.ink);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 300, 480);
  ctx.clip();
  if (shot) guide(ctx, balls, shot);
  for (const b of balls) {
    if (b.sunk) continue;
    if (shot && b === target(balls)) {
      disc(ctx, b, 14, colors.tangerine);
      disc(ctx, b, 12.5, colors.ink);
    }
    disc(ctx, { x: b.x + 1, y: b.y + 2 }, radius, colors.ink);
    disc(ctx, b, radius, b.id === 7 ? colors.pink : b.id === 8 ? colors.ink : colors.paper);
    if (b.id === 9) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = colors.tangerine;
      ctx.fillRect(b.x - 10, b.y - 6, 20, 12);
      ctx.restore();
    }
    if (b.id) {
      disc(ctx, b, 6.7, colors.paper);
      ctx.fillStyle = colors.ink;
      ctx.font = '900 11px "Purrhaps Nunito", system-ui';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(b.id), b.x, b.y + .5);
    }
    disc(ctx, { x: b.x - 5, y: b.y - 6 }, 1.8, "#ffffffa0");
  }
  ctx.restore();
}

start(limit, (seed, saved, client) => {
  const balls = rack(seed);
  const shots = history(saved, limit);
  let hint = "Tap or drag to aim. Use the arrows to fine-tune.";
  for (const shot of shots) hint = shoot(balls, shot);
  const cue = balls[0]!;
  aim({
    label: "Pool table. Aim the cue ball at the highlighted number.",
    action: "Shoot",
    origin: () => cue,
    initialAngle() {
      const next: Point = target(balls)!;
      return Math.atan2(next.y - cue.y, next.x - cue.x);
    },
    draw: (ctx, shot) => draw(ctx, balls, shot),
    play(shot) {
      const frames: Array<(ctx: Context) => void> = [];
      shots.push(shot);
      client.saveState(shots);
      client.reportGuess(shots.length);
      hint = shoot(balls, shot, (frame) => frames.push((ctx) => draw(ctx, frame, null)));
      return frames;
    },
    status() {
      const next = target(balls);
      const finished = !next || shots.length === limit;
      const title = finished ? pickLine(next ? "lost" : "won", seed) : `Aim for ${next.id}`;
      return { title, hint: finished ? "7 → 8 → 9  ·  Three shots is perfect." : hint, finished, limit, used: shots.length };
    },
    finish() {
      const won = !target(balls);
      const score = won ? `${shots.length} shots${shots.length === 3 ? " · Perfect!" : ""}`
        : `${balls.filter((b) => b.sunk).length} of 3 pocketed`;
      client.complete({ outcome: won ? "won" : "lost", tries: shots.length, shareBody: score });
    },
  });
});
