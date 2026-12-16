import { type Body, distance, launch, type Point, rails, roll, type Shot } from "@purrhaps/play/motion";
import { SHARE_EMOJI } from "@purrhaps/theme";

/** A table: its size, where the ball starts and the paw prints on it. */
export interface Layout {
  width: number;
  height: number;
  start: Point;
  prints: readonly Point[];
}

export const BOARD: Layout = {
  width: 300,
  height: 480,
  start: { x: 150, y: 432 },
  prints: [
    { x: 45, y: 49 }, { x: 168, y: 76 }, { x: 251, y: 41 },
    { x: 91, y: 146 }, { x: 239, y: 158 }, { x: 40, y: 236 },
    { x: 151, y: 213 }, { x: 262, y: 260 }, { x: 105, y: 296 },
    { x: 207, y: 339 }, { x: 48, y: 390 }, { x: 255, y: 427 },
  ],
};

export const WIN_AT = 5;
export const BALL_RADIUS = 10;
const HIT_RADIUS = 29;
const FRAME_TICKS = 6;

export interface Ball extends Body {
  hits: Set<number>;
  /** Where the ball has been, sampled once per animation frame. */
  path: Point[];
  /** How many times it has banked off a wall. */
  walls: number;
}

export function initial(layout = BOARD): Ball {
  const { x, y } = layout.start;
  return { x, y, vx: 0, vy: 0, hits: new Set(), path: [], walls: 0 };
}

export function bounce(ball: Ball, shot: Shot, capture?: (ball: Ball) => void, layout = BOARD) {
  launch(ball, shot);
  ball.path.push({ x: ball.x, y: ball.y });
  for (let tick = 0; ball.vx || ball.vy; tick++) {
    roll(ball, 132);
    const { vx, vy } = ball;
    rails(ball, BALL_RADIUS, layout.width, layout.height, .98);
    if (Math.sign(ball.vx) !== Math.sign(vx) || Math.sign(ball.vy) !== Math.sign(vy)) ball.walls++;
    for (const [i, p] of layout.prints.entries()) {
      if (distance(ball, p) <= HIT_RADIUS) ball.hits.add(i);
    }
    if (tick % FRAME_TICKS === 0) {
      ball.path.push({ x: ball.x, y: ball.y });
      capture?.({ ...ball, hits: new Set(ball.hits), path: ball.path.slice() });
    }
  }
  ball.path.push({ x: ball.x, y: ball.y });
}

export interface Score {
  outcome: "won" | "lost";
  /** Cat-themed headline, e.g. "7 of 12 paw prints". */
  scoreLabel: string;
  /** 0..100: the share of paw prints hit. A full clear is reachable, so 100 means perfect. */
  score: number;
  perfect: boolean;
  /** Spoiler-free: a sorted bar and Mewtex's reaction, never which prints or the shot. */
  shareBody: string;
}

export function scoreOf(hits: number, total = BOARD.prints.length): Score {
  const perfect = hits === total;
  const outcome = hits >= WIN_AT ? "won" : "lost";
  const bar = SHARE_EMOJI.hit.repeat(hits) + SHARE_EMOJI.miss.repeat(total - hits);
  const line = perfect
    ? "🧶 Every paw print lit. Mewtex is filing a bug report."
    : outcome === "won" ? "🧶 Banked it past Mewtex. 🐾" : "🧶 Mewtex keeps the yarn. 😼";
  return {
    outcome,
    scoreLabel: `${hits} of ${total} paw prints`,
    score: Math.round((hits / total) * 100),
    perfect,
    shareBody: `${bar}\n${line}`,
  };
}
