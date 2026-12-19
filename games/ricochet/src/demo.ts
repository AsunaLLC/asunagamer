/** The how-to-play walkthrough, drawn with the game's own pieces and physics. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import type { Shot } from "@purrhaps/play/motion";
import { PALETTE as colors } from "@purrhaps/theme";
import { PRINTS } from "./content";
import { type Ball, bounce, initial, type Layout, SHOTS, WIN_AT } from "./logic";
import { drawPrint, drawTable } from "./view";

/**
 * A small landscape table, not today's board, with six numbered prints. Shot 1
 * lights 1 to 3 and rolls over print 4 too early to count; shot 2 starts where
 * the ball stopped and lights 4 and 5. Print 6 is missed.
 */
export const DEMO_TABLE: Layout = {
  width: 480,
  height: 300,
  start: { x: 70, y: 240 },
  prints: [
    { x: 132, y: 107 }, { x: 278, y: 221 }, { x: 339, y: 230 },
    { x: 239, y: 139 }, { x: 33, y: 71 }, { x: 418, y: 259 },
  ],
  friction: 200,
};
const deg = (d: number) => d * Math.PI / 180;
export const DEMO_SHOTS: Shot[] = [{ angle: deg(-65.04), power: 65 }, { angle: deg(220.45), power: 60 }];

const PAD = 16;
const FRAMES_PER_MS = .06; // the game's own replay speed
type Context = CanvasRenderingContext2D;

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function felt(ctx: Context) {
  const { width: w, height: h } = DEMO_TABLE;
  ctx.clearRect(-PAD, -PAD, w + 2 * PAD, h + 2 * PAD);
  ctx.fillStyle = colors.ink;
  ctx.beginPath();
  ctx.roundRect(-PAD, -PAD, w + 2 * PAD, h + 2 * PAD, 22);
  ctx.fill();
  ctx.fillStyle = colors.paper;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = colors.cream;
  for (let x = 60; x < w; x += 60) {
    for (const y of [-8, h + 8]) {
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
}

function powerMeter(ctx: Context, power: number) {
  const x = 150, y = DEMO_TABLE.height + 3, w = 180, h = 10;
  ctx.fillStyle = colors.ink;
  ctx.fillRect(x - 4, y - 3, w + 8, h + 6);
  ctx.fillStyle = colors.cream;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = colors.tangerine;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(h, w * power / 100), h, 5);
  ctx.fill();
}

function fingerRing(ctx: Context, at: { x: number; y: number }, t: number) {
  ctx.save();
  ctx.globalAlpha = 1 - t * .6;
  ctx.beginPath();
  ctx.arc(at.x, at.y, 16 + 10 * (1 - t), 0, 2 * Math.PI);
  ctx.strokeStyle = colors.pink;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

const ease = (t: number) => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

/** Draw a canvas scene into the stage, animating `paint(t)` for t from 0 to 1 while it stays on screen. */
function scene(ms: number, paint: (ctx: Context, t: number) => void) {
  return (stage: HTMLElement) => {
    const canvas = stage.appendChild(el("canvas", "demo-table"));
    canvas.width = (DEMO_TABLE.width + 2 * PAD) * 2;
    canvas.height = (DEMO_TABLE.height + 2 * PAD) * 2;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(2, 2);
    ctx.translate(PAD, PAD);
    const draw = (t: number) => {
      felt(ctx);
      paint(ctx, t);
    };
    if (reducedMotion()) return draw(1);
    const start = performance.now();
    const tick = (now: number) => {
      if (!canvas.isConnected) return;
      const t = Math.min(1, (now - start) / ms);
      draw(t);
      if (t < 1) requestAnimationFrame(tick);
    };
    draw(0);
    requestAnimationFrame(tick);
  };
}

const AIM_FROM = -Math.PI / 2;
const aimAt = (from: { x: number; y: number }, angle: number, reach = 150) => ({
  x: from.x + reach * Math.cos(angle),
  y: from.y + reach * Math.sin(angle),
});

/** The demo shots, played through the real physics once: each shot's frames and the ball after it. */
function demoRolls(): { frames: Ball[]; after: Ball }[] {
  const ball = initial(DEMO_TABLE);
  return DEMO_SHOTS.map((shot) => {
    const frames: Ball[] = [];
    bounce(ball, shot, (frame) => frames.push(frame), DEMO_TABLE);
    return { frames, after: { ...ball, perShot: ball.perShot.slice(), paths: ball.paths.slice() } };
  });
}
const rolls = demoRolls();
const [first, second] = [rolls[0]!, rolls[1]!];
const rollMs = (r: { frames: Ball[] }) => r.frames.length / FRAMES_PER_MS;
const fresh = initial(DEMO_TABLE);

function rollScene(r: { frames: Ball[]; after: Ball }) {
  return scene(rollMs(r), (ctx, t) => {
    const frame = t >= 1 ? r.after : r.frames[Math.floor(t * (r.frames.length - 1))] ?? r.after;
    drawTable(ctx, DEMO_TABLE, frame, null);
  });
}

export const INTRO: IntroOptions = {
  title: "Ricochet",
  tagline: `${SHOTS} shots. Bounce the ball off the walls to hit the numbered paw prints in order.`,
  rules: [
    "Tap or drag on the table to aim. The arrow buttons fine-tune it. Then set the power and Launch.",
    "Prints only light in number order: 1, then 2, then 3. Rolling over a later print does nothing.",
    "The ball stays where it stops. Your next shot starts from there.",
    `You get ${SHOTS} shots. Hit ${WIN_AT} of the ${PRINTS} prints to clear it, all ${PRINTS} for a perfect score.`,
  ],
  demo: [
    {
      caption: "Mewtex numbered the paw prints. Hit them in order: 1, then 2, then 3.",
      render: scene(1200, (ctx, t) => {
        DEMO_TABLE.prints.forEach((p, i) => {
          const s = Math.min(1, Math.max(0, t * 7 - i));
          if (s <= 0) return;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(s, s);
          drawPrint(ctx, { x: 0, y: 0 }, i === 0 ? "next" : "open", i + 1);
          ctx.restore();
        });
        drawTable(ctx, { ...DEMO_TABLE, prints: [] }, fresh, null);
      }),
    },
    {
      caption: "Tap or drag on the table to aim, set the power, then Launch.",
      duration: 3200,
      render: scene(1800, (ctx, t) => {
        const aim = DEMO_SHOTS[0]!;
        const angle = AIM_FROM + (aim.angle - AIM_FROM) * ease(t);
        const power = Math.round(20 + (aim.power - 20) * ease(t));
        drawTable(ctx, DEMO_TABLE, fresh, { angle, power });
        fingerRing(ctx, aimAt(DEMO_TABLE.start, angle), t);
        powerMeter(ctx, power);
      }),
    },
    {
      caption: "It bounces off the walls and lights 1, 2, 3. Passing 4 too early doesn't count.",
      duration: Math.ceil(rollMs(first)) + 1400,
      render: rollScene(first),
    },
    {
      caption: "The ball stays where it stopped. Shot 2 starts there and lights 4 and 5.",
      duration: Math.ceil(rollMs(second)) + 1400,
      render: rollScene(second),
    },
    {
      caption: `${second.after.lit} of ${DEMO_TABLE.prints.length} here. Today: ${SHOTS} shots, ${WIN_AT} of ${PRINTS} clears it, all ${PRINTS} is a perfect score.`,
      duration: 4200,
      render: scene(1, (ctx) => drawTable(ctx, DEMO_TABLE, second.after, null, true)),
    },
  ],
};
