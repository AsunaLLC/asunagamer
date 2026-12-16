export interface Point { x: number; y: number }
export interface Body extends Point { vx: number; vy: number }
export interface Shot { angle: number; power: number }

export function history(saved: unknown, limit: number): Shot[] {
  if (saved === null) return [];
  if (!Array.isArray(saved) || saved.length > limit || !saved.every((s) =>
    s && Number.isFinite(s.angle) && Number.isInteger(s.power) && s.power >= 1 && s.power <= 100)) {
    throw new Error("Invalid shot history.");
  }
  return saved;
}

export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function launch(ball: Body, shot: Shot) {
  const speed = 60 + shot.power * 7;
  ball.vx = Math.cos(shot.angle) * speed;
  ball.vy = Math.sin(shot.angle) * speed;
}

// Fixed steps keep both collisions and replays independent of display refresh rate.
export const hz = 360;
export function roll(ball: Body, friction = 210) {
  ball.x += ball.vx / hz;
  ball.y += ball.vy / hz;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed === 0) return;
  const scale = Math.max(0, 1 - friction / (hz * speed));
  ball.vx *= scale;
  ball.vy *= scale;
}

export function rails(ball: Body, radius: number, width: number, height: number, restitution = .82) {
  for (const [p, v, max] of [["x", "vx", width], ["y", "vy", height]] as const) {
    if (ball[p] < radius || ball[p] > max - radius) {
      ball[p] = Math.min(max - radius, Math.max(radius, ball[p]));
      ball[v] *= -restitution;
    }
  }
}
