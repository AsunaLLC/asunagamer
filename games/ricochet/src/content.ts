/**
 * Ricochet's daily payload: where the yarn ball starts, the twelve paw
 * prints on the standard 300×480 table and, optionally, how thick the felt
 * is. DOM-free: `pnpm assemble` and the mewtex-daily skill import it too.
 */
import type { ContentKeys } from "@purrhaps/core";
import { distance, type Point } from "@purrhaps/play/motion";
import { bounce, FRICTION, initial, type Layout, WIN_AT } from "./logic";

export interface Puzzle {
  start: Point;
  prints: Point[];
  /**
   * Felt drag in px/s², FRICTION (132) when omitted. Thicker felt (up to
   * MAX_FRICTION) means shorter rolls, so full-power spraying stops working
   * and the route has to be planned.
   */
  friction?: number;
}

export const MAX_FRICTION = 400;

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
  if (raw.friction === undefined) return { start, prints };
  const { friction } = raw;
  if (!Number.isInteger(friction) || (friction as number) < FRICTION || (friction as number) > MAX_FRICTION) {
    throw new Error(`friction must be a whole number from ${FRICTION} to ${MAX_FRICTION}`);
  }
  return { start, prints, friction: friction as number };
}

export function contentKeys(p: Puzzle): ContentKeys {
  const at = (q: Point) => `${q.x},${q.y}`;
  const felt = p.friction === undefined ? "" : ` felt ${p.friction}`;
  return { answer: `start ${at(p.start)}: ${p.prints.map(at).join(" ")}${felt}`, options: p.prints.map(at) };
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

/** The first full clear found, searching the hardest-hitting shots first, or null. */
export function fullClear(p: Puzzle): { angle: number; power: number } | null {
  const layout = layoutOf(p);
  // Every angle the aim buttons reach (quarter degrees), strongest powers first: full clears need long rolls.
  for (let power = 100; power >= 30; power--) {
    for (let step = 0; step < 1440; step++) {
      const angle = (step / 1440) * 2 * Math.PI;
      const ball = initial(layout);
      bounce(ball, { angle, power }, undefined, layout);
      if (ball.hits.size === PRINTS) return { angle, power };
    }
  }
  return null;
}

/**
 * Quality gate. Returns problems, or [] when a full clear is possible. Fast
 * when it passes (the search stops at the first full clear). The depth bar
 * (random shots rarely win) is measured by the difficulty test, not here.
 */
export function qualityProblems(p: Puzzle): string[] {
  return fullClear(p) ? [] : [`no shot lights all ${PRINTS} prints; a full clear must be possible`];
}
