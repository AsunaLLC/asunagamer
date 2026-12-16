import { type Body, distance, launch, rails, roll, type Shot } from "@purrhaps/play/motion";

export const cup = { x: 150, y: 56 };
export const yarn = [
  { x: 150, y: 240, radius: 48 },
  { x: 70, y: 139, radius: 30 },
  { x: 230, y: 341, radius: 30 },
];
export interface Ball extends Body { sunk: boolean }
export function tee(): Ball {
  return { x: 150, y: 424, vx: 0, vy: 0, sunk: false };
}

export function putt(ball: Ball, shot: Shot, capture?: (ball: Ball) => void) {
  launch(ball, shot);
  for (let tick = 0; ball.vx || ball.vy; tick++) {
    roll(ball);
    rails(ball, 10, 300, 480, .95);
    for (const obstacle of yarn) {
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
    if (distance(ball, cup) < 15) {
      Object.assign(ball, cup, { vx: 0, vy: 0, sunk: true });
    }
    if (tick % 6 === 0) capture?.({ ...ball });
  }
}
