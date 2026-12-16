/**
 * Ricochet's daily payload: where the yarn ball starts and the twelve paw
 * prints on the standard 300×480 table. DOM-free: `pnpm assemble` and the
 * mewtex-daily skill import it too.
 */
import type { ContentKeys } from "@purrhaps/core";
import { distance, type Point } from "@purrhaps/play/motion";
import { bounce, initial, type Layout, WIN_AT } from "./logic";

export interface Puzzle {
  start: Point;
  prints: Point[];
}

export const WIDTH = 300;
export const HEIGHT = 480;
export const PRINTS = 12;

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

export function layoutOf(p: Puzzle): Layout {
  return { width: WIDTH, height: HEIGHT, ...p };
}

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isRecord(raw) || !Array.isArray(raw.prints)) throw new Error("expected { start, prints: [...] }");
  const start = point(raw.start, "start", 20);
  if (raw.prints.length !== PRINTS) throw new Error(`expected exactly ${PRINTS} paw prints`);
  const prints = raw.prints.map((p, i) => point(p, `print ${i + 1}`, 24));
  for (const [i, p] of prints.entries()) {
    if (distance(p, start) < 48) throw new Error(`print ${i + 1} is too close to the start`);
    for (const q of prints.slice(i + 1)) {
      if (distance(p, q) < 44) throw new Error(`print ${i + 1} overlaps another print (keep them 44px apart)`);
    }
  }
  return { start, prints };
}

export function contentKeys(p: Puzzle): ContentKeys {
  const at = (q: Point) => `${q.x},${q.y}`;
  return { answer: `start ${at(p.start)}: ${p.prints.map(at).join(" ")}`, options: p.prints.map(at) };
}

/** Share of random shots that win, from the last `qualityProblems` sweep. Reported, not gated. */
export interface Difficulty {
  randomWinRate: number;
  best: number;
}

/** Sweep every aimable angle at common powers: how often a random shot wins, and the best shot. */
export function difficulty(p: Puzzle): Difficulty {
  const layout = layoutOf(p);
  let best = 0;
  let wins = 0;
  let shots = 0;
  // Every angle the aim buttons reach (quarter degrees), at the powers players use most.
  for (let step = 0; step < 1440; step++) {
    for (const power of [40, 60, 80, 100]) {
      const ball = initial(layout);
      bounce(ball, { angle: (step / 1440) * 2 * Math.PI, power }, undefined, layout);
      best = Math.max(best, ball.hits.size);
      shots++;
      if (ball.hits.size >= WIN_AT) wins++;
    }
  }
  return { randomWinRate: wins / shots, best };
}

/**
 * Quality gate (slow: a few thousand simulated shots). Returns problems, or
 * [] when a full clear is possible. Aim for a random-shot win rate well under
 * a third (see `difficulty`); the first tables sit near half.
 */
export function qualityProblems(p: Puzzle): string[] {
  const { best } = difficulty(p);
  return best < PRINTS ? [`the best shot found lights ${best} of ${PRINTS} prints; a full clear must be possible`] : [];
}
