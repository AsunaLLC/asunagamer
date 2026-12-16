import { type Body, distance, launch, type Point, rails, roll, type Shot } from "@purrhaps/play/motion";

export interface Ball extends Body { id: number; sunk: boolean }
export const radius = 10;
export const pockets = [0, 300].flatMap((x) => [0, 240, 480].map((y) => ({ x, y })));
export const limit = 9;

export function rack(seed: number): Ball[] {
  const offset = (seed % 5 - 1) * 4;
  function place(id: number, x: number, y: number) {
    return { id, x: seed % 2 ? 300 - x : x, y: seed % 4 >= 2 ? 480 - y : y, vx: 0, vy: 0, sunk: false };
  }
  return [place(0, 181 + offset, 285), place(7, 93, 105), place(8, 230, 164), place(9, 85, 355 - offset)];
}

export function target(balls: Ball[]) {
  return balls.find((b) => b.id && !b.sunk);
}

function spot(ball: Ball, balls: Ball[], home: Point) {
  const free = (p: Point) => balls.every((b) => b.sunk || distance(p, b) > radius * 2);
  let p = home;
  for (let y = 60; !free(p); y += 24) p = { x: 150, y };
  Object.assign(ball, { x: p.x, y: p.y, sunk: false, vx: 0, vy: 0 });
}

function collide(a: Ball, b: Ball) {
  const d = distance(a, b);
  if (d >= 2 * radius || d === 0) return false;
  const nx = (b.x - a.x) / d;
  const ny = (b.y - a.y) / d;
  const overlap = radius - d / 2;
  a.x -= overlap * nx;
  a.y -= overlap * ny;
  b.x += overlap * nx;
  b.y += overlap * ny;
  const impulse = ((a.vx - b.vx) * nx + (a.vy - b.vy) * ny) * .98;
  if (impulse <= 0) return false;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  return true;
}

export function shoot(balls: Ball[], shot: Shot, capture?: (balls: Ball[]) => void) {
  const cue = balls[0]!;
  const next = target(balls);
  if (!next) throw new Error("Table already cleared.");
  const before = balls.map((b) => ({ ...b }));
  let first: number | undefined;
  launch(cue, shot);
  for (let tick = 0; balls.some((b) => b.vx || b.vy); tick++) {
    for (const b of balls) {
      if (b.sunk) continue;
      roll(b);
      if (pockets.some((p) => distance(p, b) < 20)) {
        b.sunk = true;
        b.vx = b.vy = 0;
      } else rails(b, radius, 300, 480);
    }
    for (const [i, a] of balls.entries()) {
      if (a.sunk) continue;
      for (const b of balls.slice(i + 1)) {
        if (!b.sunk && collide(a, b) && a === cue) first ??= b.id;
      }
    }
    if (tick % 6 === 0) capture?.(balls.map((b) => ({ ...b })));
  }
  const scratch = cue.sunk;
  const scored = !scratch && first === next.id && next.sunk;
  for (const [i, b] of balls.entries()) {
    if (b.sunk && !before[i]!.sunk && !(b === next && scored)) spot(b, balls, before[i]!);
  }
  if (scratch) return "Scratch. Pocketed balls return to the table.";
  if (first !== next.id) return `Hit the ${next.id} first.`;
  return scored ? `${next.id} down!` : "Missed. Adjust your aim or power.";
}
