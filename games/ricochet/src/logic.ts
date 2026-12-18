import { aboveChance, grade, type Graded } from "@purrhaps/play/grade";
import { countLabel } from "@purrhaps/play/labels";
import { type Body, distance, launch, type Point, rails, roll, type Shot } from "@purrhaps/play/motion";
import { SHARE_EMOJI } from "@purrhaps/theme";

/** A table: its size, where the ball starts and the numbered paw prints on it, in order. */
export interface Layout {
  width: number;
  height: number;
  start: Point;
  prints: readonly Point[];
  /** Felt drag in px/s². Thicker felt stops the ball sooner. Default FRICTION. */
  friction?: number;
}

/** Shots per puzzle; keep in step with package.json `maxTries`. */
export const SHOTS = 4;
/**
 * The chance line: random aim and power light 3 prints or fewer in 95 of 100 games. That many is
 * Knocked off; the score rescales the prints above it.
 */
export const CHANCE_PRINTS = 3;
/** Prints lit (in order) needed to clear the table. */
export const WIN_AT = CHANCE_PRINTS + 1;
/** The standard felt. */
export const FRICTION = 132;
export const BALL_RADIUS = 10;
export const HIT_RADIUS = 29;
const FRAME_TICKS = 6;

export interface Ball extends Body {
  /** Prints light in number order, so prints 0..lit-1 are lit. */
  lit: number;
  /** How many prints each shot lit. */
  perShot: number[];
  /** Where the ball has been, one list per shot, sampled once per animation frame. */
  paths: Point[][];
  /** How many times it has bounced off a wall, over all shots. */
  walls: number;
}

export function initial(layout: Layout): Ball {
  const { x, y } = layout.start;
  return { x, y, vx: 0, vy: 0, lit: 0, perShot: [], paths: [], walls: 0 };
}

/**
 * Play one shot from wherever the ball rests. Only the next print in number
 * order can light; rolling over any other print does nothing.
 */
export function bounce(ball: Ball, shot: Shot, capture: ((ball: Ball) => void) | undefined, layout: Layout) {
  launch(ball, shot);
  const path: Point[] = [{ x: ball.x, y: ball.y }];
  ball.paths.push(path);
  ball.perShot.push(0);
  const shotIndex = ball.perShot.length - 1;
  const { prints } = layout;
  for (let tick = 0; ball.vx || ball.vy; tick++) {
    roll(ball, layout.friction ?? FRICTION);
    const { vx, vy } = ball;
    rails(ball, BALL_RADIUS, layout.width, layout.height, .98);
    if (Math.sign(ball.vx) !== Math.sign(vx) || Math.sign(ball.vy) !== Math.sign(vy)) ball.walls++;
    for (let next = prints[ball.lit]; next && distance(ball, next) <= HIT_RADIUS; next = prints[ball.lit]) {
      ball.lit++;
      ball.perShot[shotIndex]!++;
    }
    if (tick % FRAME_TICKS === 0) {
      path.push({ x: ball.x, y: ball.y });
      capture?.({ ...ball, perShot: ball.perShot.slice(), paths: [...ball.paths.slice(0, -1), path.slice()] });
    }
  }
  path.push({ x: ball.x, y: ball.y });
}

/** Play a list of shots from the start, as a saved game is replayed. */
export function playAll(layout: Layout, shots: readonly Shot[]): Ball {
  const ball = initial(layout);
  for (const shot of shots) {
    if (ball.lit === layout.prints.length) break;
    bounce(ball, shot, undefined, layout);
  }
  return ball;
}

export interface Score {
  outcome: Graded["outcome"];
  /** Result line from @purrhaps/play/labels, e.g. "7/12 paw prints". */
  scoreLabel: string;
  /** 0..100: the prints lit above the chance line. A full clear is always possible (the payload carries one). */
  score: number;
  perfect: boolean;
  /** Spoiler-free: how many prints each shot lit, and Mewtex's reaction. */
  shareBody: string;
}

export function scoreOf(lit: number, total: number, perShot: readonly number[] = []): Score {
  const graded = grade({ score: aboveChance(lit, CHANCE_PRINTS, total), perfect: lit === total });
  const { outcome, perfect } = graded;
  const shots = perShot.map((n) => (n ? SHARE_EMOJI.hit.repeat(n) : "⬜")).join(" · ");
  const line = perfect
    ? "🧶 Every paw print, in order. Mewtex is filing a bug report."
    : outcome === "won" ? "🧶 Banked it past Mewtex. 🐾" : "🧶 Mewtex keeps the yarn. 😼";
  return {
    ...graded,
    scoreLabel: countLabel(lit, total, "paw prints"),
    shareBody: shots ? `${shots}\n${line}` : line,
  };
}
