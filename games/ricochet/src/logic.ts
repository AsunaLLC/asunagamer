import { type Body, distance, launch, rails, roll, type Shot } from "@purrhaps/play/motion";

export const prints = [
  { x: 45, y: 49 }, { x: 168, y: 76 }, { x: 251, y: 41 },
  { x: 91, y: 146 }, { x: 239, y: 158 }, { x: 40, y: 236 },
  { x: 151, y: 213 }, { x: 262, y: 260 }, { x: 105, y: 296 },
  { x: 207, y: 339 }, { x: 48, y: 390 }, { x: 255, y: 427 },
];
export interface Ball extends Body { hits: Set<number> }
export function initial(): Ball {
  return { x: 150, y: 432, vx: 0, vy: 0, hits: new Set() };
}

export function bounce(ball: Ball, shot: Shot, capture?: (ball: Ball) => void) {
  launch(ball, shot);
  for (let tick = 0; ball.vx || ball.vy; tick++) {
    roll(ball, 132);
    rails(ball, 10, 300, 480, .98);
    for (const [i, p] of prints.entries()) {
      if (distance(ball, p) <= 29) ball.hits.add(i);
    }
    if (tick % 6 === 0) capture?.({ ...ball, hits: new Set(ball.hits) });
  }
}
