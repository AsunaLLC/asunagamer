/**
 * Ricochet's daily payload: where the ball starts, the twelve numbered paw
 * prints (lit in array order) on the standard 300×480 table, optionally how
 * thick the felt is, and Mewtex's own route: up to four shots that light
 * every print. The route proves the puzzle can be cleared and is shown in
 * the review once the player has finished. DOM-free: `pnpm assemble` and the
 * mewtex-daily skill import it too.
 */
import type { ContentKeys } from "@purrhaps/core";
import { distance, type Point, type Shot } from "@purrhaps/play/motion";
import { FRICTION, type Layout, playAll, SHOTS } from "./logic";

export interface RouteShot {
  /** Degrees, clockwise from pointing right (so -90 is straight up the table). */
  angle: number;
  /** 1..100, as on the power slider. */
  power: number;
}

export interface Puzzle {
  start: Point;
  prints: Point[];
  /**
   * Felt drag in px/s², FRICTION (132) when omitted. Thicker felt (up to
   * MAX_FRICTION) means shorter rolls and finer control of where the ball stops.
   */
  friction?: number;
  /** Mewtex's full clear: 1..SHOTS shots that light all twelve prints in order. */
  route: RouteShot[];
}

export const WIDTH = 300;
export const HEIGHT = 480;
export const PRINTS = 12;
export const MAX_FRICTION = 400;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function point(v: unknown, what: string, margin: number): Point {
  if (!isRecord(v) || !Number.isInteger(v.x) || !Number.isInteger(v.y)) throw new Error(`${what} must be whole-number { x, y }`);
  const { x, y } = v as { x: number; y: number };
  if (x < margin || x > WIDTH - margin || y < margin || y > HEIGHT - margin) {
    throw new Error(`${what} must sit inside the ${WIDTH}×${HEIGHT} table, ${margin}px from the walls`);
  }
  return { x, y };
}

function routeShot(v: unknown, i: number): RouteShot {
  if (!isRecord(v) || typeof v.angle !== "number" || !Number.isFinite(v.angle) || Math.abs(v.angle) > 360
    || !Number.isInteger(v.power) || (v.power as number) < 1 || (v.power as number) > 100) {
    throw new Error(`route shot ${i + 1} must be { angle: degrees, power: 1..100 }`);
  }
  return { angle: v.angle, power: v.power as number };
}

export function layoutOf(p: Puzzle): Layout {
  return { width: WIDTH, height: HEIGHT, start: p.start, prints: p.prints, ...(p.friction ? { friction: p.friction } : {}) };
}

export function shotOf(r: RouteShot): Shot {
  return { angle: (r.angle * Math.PI) / 180, power: r.power };
}

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isRecord(raw) || !Array.isArray(raw.prints) || !Array.isArray(raw.route)) {
    throw new Error("expected { start, prints: [...], route: [...] }");
  }
  const start = point(raw.start, "start", 20);
  if (raw.prints.length !== PRINTS) throw new Error(`expected exactly ${PRINTS} paw prints`);
  const prints = raw.prints.map((p, i) => point(p, `print ${i + 1}`, 24));
  for (const [i, p] of prints.entries()) {
    if (distance(p, start) < 48) throw new Error(`print ${i + 1} is too close to the start`);
    for (const q of prints.slice(i + 1)) {
      if (distance(p, q) < 44) throw new Error(`print ${i + 1} overlaps another print (keep them 44px apart)`);
    }
  }
  if (raw.route.length < 1 || raw.route.length > SHOTS) throw new Error(`route must have 1 to ${SHOTS} shots`);
  const route = raw.route.map(routeShot);
  if (raw.friction === undefined) return { start, prints, route };
  const { friction } = raw;
  if (!Number.isInteger(friction) || (friction as number) < FRICTION || (friction as number) > MAX_FRICTION) {
    throw new Error(`friction must be a whole number from ${FRICTION} to ${MAX_FRICTION}`);
  }
  return { start, prints, friction: friction as number, route };
}

export function contentKeys(p: Puzzle): ContentKeys {
  const at = (q: Point) => `${q.x},${q.y}`;
  const felt = p.friction === undefined ? "" : ` felt ${p.friction}`;
  return { answer: `start ${at(p.start)}: ${p.prints.map(at).join(" ")}${felt}`, options: p.prints.map(at) };
}

/**
 * Quality gate (fast: replays four shots). Returns problems, or [] when
 * Mewtex's route lights every print. The depth bar (random and naive play
 * rarely win) is measured by src/difficulty.test.ts.
 */
export function qualityProblems(p: Puzzle): string[] {
  const ball = playAll(layoutOf(p), p.route.map(shotOf));
  return ball.lit === PRINTS ? [] : [`Mewtex's route lights ${ball.lit} of ${PRINTS} prints; it must light all of them`];
}
