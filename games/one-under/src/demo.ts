/** The how-to-play walkthrough, drawn with the game's own pieces on a practice hole (not today's course). */
import type { IntroOptions } from "@purrhaps/game-kit";
import { disc } from "@purrhaps/play/aim";
import type { Point, Shot } from "@purrhaps/play/motion";
import { PALETTE as colors } from "@purrhaps/theme";
import { type Ball, type Layout, putt, scorecard, tee } from "./logic";
import { courseCanvas, drawCourse, scorecardView } from "./view";

type Context = CanvasRenderingContext2D;
type Frame = (ctx: Context) => void;

/** A landscape practice hole: the big yarn ball blocks the straight line, the top rail is open. */
export const PRACTICE: Layout = {
  width: 480,
  height: 300,
  tee: { x: 56, y: 150 },
  cup: { x: 424, y: 150 },
  yarn: [
    { x: 240, y: 150, radius: 48 },
    { x: 140, y: 244, radius: 24 },
    { x: 350, y: 238, radius: 26 },
  ],
};

const deg = (d: number) => d * Math.PI / 180;
/** Straight at the cup: the yarn bats it back. */
export const BLOCKED: Shot = { angle: 0, power: 40 };
/** From where the blocked putt stops: off the top rail and in. */
export const BANK: Shot = { angle: deg(-41), power: 62 };

const ease = (t: number) => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
const range = (n: number) => Array.from({ length: n }, (_, i) => i / Math.max(1, n - 1));
const copy = (ball: Ball): Ball => ({ ...ball, stops: [...ball.stops] });
const course = (ball: Ball, shot: Shot | null): Frame => (ctx) => drawCourse(ctx, PRACTICE, ball, shot);

function finger(ctx: Context, from: Point, angle: number, pressed: boolean) {
  const at = { x: from.x + 118 * Math.cos(angle), y: from.y + 118 * Math.sin(angle) };
  ctx.globalAlpha = .9;
  disc(ctx, at, pressed ? 11 : 13, colors.tangerine);
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = colors.ink;
  ctx.stroke();
}

function powerMeter(ctx: Context, power: number) {
  ctx.fillStyle = colors.paper;
  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(12, 12, 150, 26, 13);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = colors.purple;
  ctx.beginPath();
  ctx.roundRect(16, 16, 142 * power / 100, 18, 9);
  ctx.fill();
  ctx.fillStyle = colors.ink;
  ctx.font = "900 15px 'Purrhaps Nunito', ui-rounded, system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText(`Power ${Math.round(power)}%`, 172, 26);
}

/** Wind the power up to the shot's, then roll it out exactly as the game would. */
function strokeFrames(ball: Ball, shot: Shot): Frame[] {
  const windUp = range(36).map((t) => {
    const power = Math.max(1, shot.power * ease(t));
    const aimed = { angle: shot.angle, power };
    return (ctx: Context) => {
      course(ball, aimed)(ctx);
      powerMeter(ctx, power);
    };
  });
  const hold = Array<Frame>(20).fill((ctx) => {
    course(ball, shot)(ctx);
    powerMeter(ctx, shot.power);
  });
  const rolled = copy(ball);
  const roll: Frame[] = [];
  putt(rolled, shot, (frame) => roll.push(course(frame, null)), PRACTICE);
  return [...windUp, ...hold, ...roll, course(rolled, null)];
}

function film(frames: Frame[]) {
  return (stage: HTMLElement) => {
    const { canvas, ctx } = courseCanvas(PRACTICE);
    canvas.className = "ou-demo";
    stage.appendChild(canvas);
    const last = frames[frames.length - 1];
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      last?.(ctx);
      return;
    }
    let shown = false;
    const begin = performance.now();
    const tick = (now: number) => {
      // Stop once the player moves on to another step or closes the intro.
      if (!stage.contains(canvas) || (shown && !canvas.isConnected)) return;
      shown ||= canvas.isConnected;
      (frames[Math.floor((now - begin) * .06)] ?? last)?.(ctx);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
}

const atTee = tee(PRACTICE);
const blocked = copy(atTee);
putt(blocked, BLOCKED, undefined, PRACTICE);
const holed = copy(blocked);
putt(holed, BANK, undefined, PRACTICE);

const pulse = range(120).map((t): Frame => (ctx) => {
  course(atTee, null)(ctx);
  ctx.globalAlpha = 1 - (t * 2) % 1;
  for (const point of [PRACTICE.cup, atTee]) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 20 + 22 * ((t * 2) % 1), 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = colors.purple;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
});

const sweep = range(150).map((t): Frame => {
  const angle = deg(24) - deg(65) * ease(Math.min(1, t * 1.25));
  return (ctx) => {
    course(atTee, { angle, power: 50 })(ctx);
    finger(ctx, atTee, angle, t > .1);
  };
});

export const INTRO: IntroOptions = {
  title: "One Under",
  tagline: "A tiny golf course, three yarn balls and six lives. Beat par in two putts.",
  rules: [
    "Tap or drag on the green to aim. The turn buttons fine-tune it.",
    "Set the power, then Putt. Every stroke costs a paw, and you have six.",
    "Yarn bumpers bat the ball away. The rails bank it back.",
    "Par is three. Sink it in two or fewer for a purrfect round.",
  ],
  demo: [
    { caption: "Putt the ball from the tee into the cup. Par is three.", duration: 2400, render: film(pulse) },
    { caption: "Drag on the green to aim. The dotted line shows where it'll roll.", duration: 3000, render: film(sweep) },
    {
      caption: "Set the power and putt. Straight at the cup? The yarn bats it right back.",
      duration: 3600,
      render: film(strokeFrames(atTee, BLOCKED)),
    },
    {
      caption: "Bank off a rail to sneak around the yarn and drop it in.",
      duration: 3600,
      render: film(strokeFrames(blocked, BANK)),
    },
    {
      caption: "Six strokes max. Two or fewer beats par: a purrfect round.",
      duration: 3400,
      render(stage) {
        stage.appendChild(scorecardView(scorecard(holed, PRACTICE))).classList.add("kit-pop");
      },
    },
  ],
};
