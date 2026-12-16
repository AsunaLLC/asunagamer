/**
 * One Under's daily payload: the hole (tee, cup and yarn bumpers) on the
 * standard 300×480 green. DOM-free: `pnpm assemble` and the mewtex-daily
 * skill import it too.
 */
import type { ContentKeys } from "@purrhaps/core";
import { distance, type Point } from "@purrhaps/play/motion";
import { type Ball, type Layout, putt, tee } from "./logic";

export interface Puzzle {
  tee: Point;
  cup: Point;
  yarn: { x: number; y: number; radius: number }[];
}

export const WIDTH = 300;
export const HEIGHT = 480;
const BALL = 10;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function point(v: unknown, what: string, margin: number): Point {
  if (!isRecord(v) || !Number.isInteger(v.x) || !Number.isInteger(v.y)) throw new Error(`${what} must be whole-number { x, y }`);
  const { x, y } = v as { x: number; y: number };
  if (x < margin || x > WIDTH - margin || y < margin || y > HEIGHT - margin) {
    throw new Error(`${what} must sit inside the ${WIDTH}×${HEIGHT} green, ${margin}px from the rails`);
  }
  return { x, y };
}

export function layoutOf(p: Puzzle): Layout {
  return { width: WIDTH, height: HEIGHT, ...p };
}

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isRecord(raw) || !Array.isArray(raw.yarn)) throw new Error("expected { tee, cup, yarn: [...] }");
  const teeAt = point(raw.tee, "tee", 24);
  const cup = point(raw.cup, "cup", 24);
  if (raw.yarn.length < 1 || raw.yarn.length > 5) throw new Error("expected 1–5 yarn bumpers");
  const yarn = raw.yarn.map((y, i) => {
    const at = point(y, `yarn ${i + 1}`, 0);
    const radius = isRecord(y) ? y.radius : undefined;
    if (!Number.isInteger(radius) || (radius as number) < 16 || (radius as number) > 60) {
      throw new Error(`yarn ${i + 1}: radius must be a whole number from 16 to 60`);
    }
    return { ...at, radius: radius as number };
  });
  if (distance(teeAt, cup) < 250) throw new Error("tee and cup must be at least 250px apart");
  for (const [i, y] of yarn.entries()) {
    for (const [name, p] of [["tee", teeAt], ["cup", cup]] as const) {
      if (distance(y, p) < y.radius + BALL + 16) throw new Error(`yarn ${i + 1} sits on the ${name}`);
    }
  }
  return { tee: teeAt, cup, yarn };
}

export function contentKeys(p: Puzzle): ContentKeys {
  const at = (q: Point) => `${q.x},${q.y}`;
  return {
    answer: `tee ${at(p.tee)} cup ${at(p.cup)}`,
    options: p.yarn.map((y) => `${at(y)} r${y.radius}`),
  };
}

const ANGLES = 144;
const POWERS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

/**
 * Quality gate (slow: a few thousand simulated putts). Returns problems, or
 * [] when the hole is fair: a straight putt doesn't drop, holes in one are
 * rare (at most 2% of random putts), and one under par (two strokes) is reachable.
 */
export function qualityProblems(p: Puzzle): string[] {
  const layout = layoutOf(p);
  const problems: string[] = [];
  const toward = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);

  const straight = tee(layout);
  for (const power of POWERS) {
    const ball = tee(layout);
    putt(ball, { angle: toward(straight, p.cup), power }, undefined, layout);
    if (ball.sunk) {
      problems.push(`a straight putt at the cup drops (power ${power}); put yarn in the way`);
      break;
    }
  }

  let aces = 0;
  let underPar = false;
  const firsts: Ball[] = [];
  for (let a = 0; a < ANGLES; a++) {
    for (const power of POWERS) {
      const ball = tee(layout);
      putt(ball, { angle: (a / ANGLES) * 2 * Math.PI, power }, undefined, layout);
      if (ball.sunk) aces++;
      else if (a % 4 === 0) firsts.push(ball);
    }
  }
  const aceRate = aces / (ANGLES * POWERS.length);
  if (aceRate > 0.02) problems.push(`${(aceRate * 100).toFixed(1)}% of random putts are holes in one (max 2%)`);
  for (const first of firsts) {
    if (underPar) break;
    for (let power = 4; power <= 100 && !underPar; power += 4) {
      const ball: Ball = { ...first, stops: [...first.stops] };
      putt(ball, { angle: toward(ball, p.cup), power }, undefined, layout);
      underPar = ball.sunk;
    }
  }
  if (!underPar && aces === 0) problems.push("no two-stroke route found: one under par must be reachable");
  return problems;
}
