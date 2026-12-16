import { OUT_OF_PAWS, parLabel } from "@purrhaps/play/labels";
import type { CourseResult } from "@purrhaps/play/course";
import { PAW } from "@purrhaps/theme";
import { type Body, distance, launch, type Point, rails, roll, type Shot } from "@purrhaps/play/motion";

export const PAR = 3;
export const MAX_STROKES = 6;

export interface Yarn extends Point { radius: number }
/** A hole: green size, tee, cup and yarn bumpers. The day's course and the intro's demo hole share it. */
export interface Layout {
  width: number;
  height: number;
  tee: Point;
  cup: Point;
  yarn: Yarn[];
}

export interface Ball extends Body {
  sunk: boolean;
  /** Where the ball came to rest after each stroke (the cup for the stroke that dropped). */
  stops: Point[];
}

export function tee(layout: Layout): Ball {
  return { ...layout.tee, vx: 0, vy: 0, sunk: false, stops: [] };
}

export function putt(ball: Ball, shot: Shot, capture: ((ball: Ball) => void) | undefined, layout: Layout) {
  launch(ball, shot);
  for (let tick = 0; ball.vx || ball.vy; tick++) {
    roll(ball);
    rails(ball, 10, layout.width, layout.height, .95);
    for (const obstacle of layout.yarn) {
      const d = distance(ball, obstacle);
      const clearance = obstacle.radius + 10;
      if (d >= clearance) continue;
      const nx = (ball.x - obstacle.x) / d;
      const ny = (ball.y - obstacle.y) / d;
      ball.x = obstacle.x + nx * clearance;
      ball.y = obstacle.y + ny * clearance;
      const inward = Math.min(0, ball.vx * nx + ball.vy * ny);
      ball.vx -= 1.8 * inward * nx;
      ball.vy -= 1.8 * inward * ny;
    }
    if (distance(ball, layout.cup) < 15) {
      Object.assign(ball, layout.cup, { vx: 0, vy: 0, sunk: true });
    }
    if (tick % 6 === 0) capture?.({ ...ball, stops: [...ball.stops] });
  }
  ball.stops.push({ x: ball.x, y: ball.y });
}

/** A finished (or in-progress) round: how many strokes were taken and whether the last one dropped. */
export interface Round { strokes: number; sunk: boolean }

export function roundOf(ball: Ball): Round {
  return { strokes: ball.stops.length, sunk: ball.sunk };
}

const PAR_NAMES = ["hole in one", "one under par", "on par", "one over par", "two over par", "three over par"];

/** e.g. `2 strokes · one under par`. */
/** The in-game scorecard line, golf names and all: "2 strokes · one under par". */
export function scorecardLabel({ strokes, sunk }: Round): string {
  const count = `${strokes} stroke${strokes === 1 ? "" : "s"}`;
  if (!sunk) return `${count} · still batting it around`;
  return `${count} · ${PAR_NAMES[strokes - 1] ?? "holed out"}`;
}

/**
 * Score out of 100. The goal is in the name: one under par (two strokes) or better
 * is a perfect round. Each stroke after that costs 20, so par is 80 (Great),
 * a bogey 60 (Good), and holing out in five or six still clears. No cup is 0.
 */
export function score({ strokes, sunk }: Round): number {
  if (!sunk) return 0;
  return Math.max(0, Math.min(100, 100 - 20 * (strokes - 2)));
}

/** Beating par is perfect; a hole in one is celebrated in the label but not required. */
export function perfect(round: Round): boolean {
  return round.sunk && round.strokes < PAR;
}

/** Golf-card notation: −1, E, +2. A round that never dropped has no score: —. */
export function toPar({ strokes, sunk }: Round): string {
  if (!sunk) return "—";
  const diff = strokes - PAR;
  return diff === 0 ? "E" : diff < 0 ? `−${-diff}` : `+${diff}`;
}

/** Spoiler-free: a paw per stroke, then the flag if it dropped or the yarn if it didn't. */
export function shareBody({ strokes, sunk }: Round): string {
  return `${PAW.repeat(strokes)}${sunk ? "⛳" : "🧶"}`;
}

/** The result line: "3 strokes · par 3", or out of paws if it never dropped. */
export function scoreLabel({ strokes, sunk }: Round): string {
  return sunk ? parLabel(strokes, ["stroke", "strokes"], PAR) : OUT_OF_PAWS;
}

/** The full result payload: holed within six is a win, scored on the strokes-vs-par curve above. */
export function result(round: Round): CourseResult {
  return {
    outcome: round.sunk ? "won" : "lost",
    scoreLabel: scoreLabel(round),
    score: score(round),
    perfect: perfect(round),
    shareBody: shareBody(round),
  };
}

export interface Scorecard {
  par: number;
  strokes: number;
  sunk: boolean;
  label: string;
  toPar: string;
  /** Feet left to the cup after each stroke; `null` once it dropped. */
  leaves: Array<number | null>;
}

/** Ten pixels to the foot: tee to cup on the real course is about 37 ft. */
export function feet(px: number) {
  return Math.max(1, Math.round(px / 10));
}

export function scorecard(ball: Ball, layout: Layout): Scorecard {
  const round = roundOf(ball);
  return {
    par: PAR,
    strokes: round.strokes,
    sunk: round.sunk,
    label: scorecardLabel(round),
    toPar: toPar(round),
    leaves: ball.stops.map((stop, i) =>
      ball.sunk && i === ball.stops.length - 1 ? null : feet(distance(stop, layout.cup))),
  };
}
