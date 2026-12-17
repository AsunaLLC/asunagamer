/** The how-to-play walkthrough, drawn with the game's own pieces and physics. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import type { Shot } from "@purrhaps/play/motion";
import { PALETTE as colors } from "@purrhaps/theme";
import { PRINTS } from "./content";
import { type Ball, bounce, initial, type Layout, WIN_AT } from "./logic";
import { drawPrint, drawTable } from "./view";

/** A small landscape table, not today's board. The demo shot lights 5 of its 7 prints. */
export const DEMO_TABLE: Layout = {
  width: 480,
  height: 300,
  start: { x: 80, y: 250 },
  prints: [
    { x: 175, y: 185 }, { x: 330, y: 75 }, { x: 448, y: 46 }, { x: 345, y: 130 },
    { x: 230, y: 212 }, { x: 110, y: 90 }, { x: 390, y: 245 },
  ],
};
export const DEMO_SHOT: Shot = { angle: -35 * Math.PI / 180, power: 60 };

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
const aimAt = (angle: number, reach = 150) => ({
  x: DEMO_TABLE.start.x + reach * Math.cos(angle),
  y: DEMO_TABLE.start.y + reach * Math.sin(angle),
});

/** The demo shot, played through the real physics once. */
function demoRoll(): { frames: Ball[]; final: Ball } {
  const final = initial(DEMO_TABLE);
  const frames: Ball[] = [];
  bounce(final, DEMO_SHOT, (frame) => frames.push(frame), DEMO_TABLE);
  return { frames, final };
}
const roll = demoRoll();
const rollMs = roll.frames.length / FRAMES_PER_MS;

export const INTRO: IntroOptions = {
  title: "Ricochet",
  tagline: "One shot. Bounce the ball off the walls through as many paw prints as you can.",
  rules: [
    "Tap or drag on the table to aim. The arrow buttons fine-tune it. Then set the power.",
    "You get one shot. The ball bounces off the walls until it stops (sooner on thick felt).",
    "Every paw print it rolls through turns purple. Each one counts once.",
    `Hit ${WIN_AT} of the ${PRINTS} prints to win. Hit all ${PRINTS} for a perfect score.`,
  ],
  demo: [
    {
      caption: "Mewtex scattered paw prints across the table. You get one shot.",
      render: scene(1200, (ctx, t) => {
        DEMO_TABLE.prints.forEach((p, i) => {
          const s = Math.min(1, Math.max(0, t * 9 - i));
          if (s <= 0) return;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(s, s);
          drawPrint(ctx, { x: 0, y: 0 }, "open");
          ctx.restore();
        });
        drawTable(ctx, { ...DEMO_TABLE, prints: [] }, initial(DEMO_TABLE), null);
      }),
    },
    {
      caption: "Tap or drag on the table to aim. The dashed line shows your aim.",
      duration: 3200,
      render: scene(1800, (ctx, t) => {
        const angle = AIM_FROM + (DEMO_SHOT.angle - AIM_FROM) * ease(t);
        drawTable(ctx, DEMO_TABLE, initial(DEMO_TABLE), { angle, power: DEMO_SHOT.power });
        fingerRing(ctx, aimAt(angle), t);
      }),
    },
    {
      caption: "Set the power. More power rolls farther and bounces off more walls.",
      duration: 3200,
      render: scene(1800, (ctx, t) => {
        const power = Math.round(15 + (DEMO_SHOT.power - 15) * ease(t));
        drawTable(ctx, DEMO_TABLE, initial(DEMO_TABLE), { angle: DEMO_SHOT.angle, power });
        powerMeter(ctx, power);
      }),
    },
    {
      caption: "Launch! The ball bounces off the walls. Every print it touches turns purple.",
      duration: Math.ceil(rollMs) + 1200,
      render: scene(rollMs, (ctx, t) => {
        const frame = t >= 1 ? roll.final : roll.frames[Math.floor(t * (roll.frames.length - 1))] ?? roll.final;
        drawTable(ctx, DEMO_TABLE, frame, null);
      }),
    },
    {
      caption: `Each print counts once. ${roll.final.hits.size} of ${DEMO_TABLE.prints.length} here: ${WIN_AT} or more wins, all of them is a perfect score.`,
      duration: 4200,
      render: scene(1, (ctx) => drawTable(ctx, DEMO_TABLE, roll.final, null)),
    },
  ],
};
