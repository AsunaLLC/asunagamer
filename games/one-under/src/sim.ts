/**
 * Bot players for One Under, run against the real physics in logic.ts.
 * `scripts/sim.ts` prints the numbers recorded in PLAYTEST.md.
 *
 * - random: any angle, any power.
 * - naive: aims roughly at the cup (±5°) with a random power, never plans a bank.
 * - skipper: aims exactly at the cup and picks the best power, but never banks
 *   or plays around the yarn.
 * - strong: searches every shot for the most forgiving hole-out, otherwise lays
 *   up where a straight putt is open; then executes with a skilled player's
 *   error (±1° of aim, ±2 power).
 */
import { distance, type Point, type Shot } from "@purrhaps/play/motion";
import { layoutOf, type Puzzle } from "./content";
import { type Ball, type Layout, MAX_STROKES, putt, result, tee } from "./logic";

export type Rand = () => number;

/** Small seeded PRNG so runs are reproducible. */
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEG = Math.PI / 180;
const toward = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);
const copy = (ball: Ball): Ball => ({ ...ball, stops: [...ball.stops] });
const clampPower = (p: number) => Math.max(1, Math.min(100, Math.round(p)));

function after(ball: Ball, shot: Shot, layout: Layout): Ball {
  const next = copy(ball);
  putt(next, shot, undefined, layout);
  return next;
}

const MISS = new Error("cannot reach the cup");

/**
 * Whether a putt drops, using the real `putt` but giving up once the ball is
 * too slow to reach the cup (friction alone stops it within v²/420 px).
 */
export function sinks(ball: Ball, shot: Shot, layout: Layout): boolean {
  const next = copy(ball);
  try {
    putt(next, shot, (frame) => {
      const speed = Math.hypot(frame.vx, frame.vy);
      if (speed * speed / 420 + 12 < distance(frame, layout.cup) - 15) throw MISS;
    }, layout);
  } catch (err) {
    if (err === MISS) return false;
    throw err;
  }
  return next.sunk;
}

export type Bot = (ball: Ball, layout: Layout, r: Rand) => Shot;

export const randomBot: Bot = (_ball, _layout, r) => ({ angle: r() * 2 * Math.PI, power: 1 + Math.floor(r() * 100) });

export const naiveBot: Bot = (ball, layout, r) => ({
  angle: toward(ball, layout.cup) + (r() * 2 - 1) * 5 * DEG,
  power: 1 + Math.floor(r() * 100),
});

/** Direct putts at the cup: the powers that drop, and the one that finishes nearest when none do. */
function bestDirect(ball: Ball, layout: Layout): { power: number; sinks: boolean } {
  const angle = toward(ball, layout.cup);
  let best = { power: 50, sinks: false, gap: Infinity };
  for (let power = 2; power <= 100; power += 2) {
    const next = after(ball, { angle, power }, layout);
    if (next.sunk) return { power, sinks: true };
    const gap = distance(next, layout.cup);
    if (gap < best.gap) best = { power, sinks: false, gap };
  }
  return best;
}

function wobble(shot: Shot, r: Rand, aim = 1, power = 2): Shot {
  return { angle: shot.angle + (r() * 2 - 1) * aim * DEG, power: clampPower(shot.power + (r() * 2 - 1) * power) };
}

export const skipperBot: Bot = (ball, layout, r) =>
  wobble({ angle: toward(ball, layout.cup), power: bestDirect(ball, layout).power }, r);

const ACE_STEP = 0.5;
const ACE_POWERS = 25;
const acePower = (j: number) => 4 + j * 4;

/** Every shot on a 0.5° × 4-power grid that holes out, scored by how many neighbours (±1°, ±4) also do. */
function bestAce(ball: Ball, layout: Layout): { shot: Shot; support: number } | null {
  const angles = 360 / ACE_STEP;
  const hits = new Uint8Array(angles * ACE_POWERS);
  for (let i = 0; i < angles; i++) {
    for (let j = 0; j < ACE_POWERS; j++) {
      if (sinks(ball, { angle: i * ACE_STEP * DEG, power: acePower(j) }, layout)) hits[i * ACE_POWERS + j] = 1;
    }
  }
  let best: { shot: Shot; support: number } | null = null;
  for (let i = 0; i < angles; i++) {
    for (let j = 0; j < ACE_POWERS; j++) {
      if (!hits[i * ACE_POWERS + j]) continue;
      let support = 0;
      for (let di = -2; di <= 2; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          const jj = j + dj;
          if (jj < 0 || jj >= ACE_POWERS) continue;
          support += hits[((i + di + angles) % angles) * ACE_POWERS + jj]!;
        }
      }
      if (!best || support > best.support) best = { shot: { angle: i * ACE_STEP * DEG, power: acePower(j) }, support };
    }
  }
  return best;
}

/** How forgiving a straight putt at the cup is from here: drops out of 3 aims × 25 powers. */
function openness(ball: Ball, layout: Layout): number {
  const angle = toward(ball, layout.cup);
  let n = 0;
  for (const da of [-1, 0, 1]) {
    for (let power = 4; power <= 100; power += 4) if (sinks(ball, { angle: angle + da * DEG, power }, layout)) n++;
  }
  return n;
}

/** A forgiving hole-out if there is one (≥ 9 of 15 neighbours), otherwise the lay-up with the most open putt. */
export function plan(ball: Ball, layout: Layout): Shot {
  const ace = bestAce(ball, layout);
  if (ace && ace.support >= 9) return ace.shot;
  const layups: Array<{ shot: Shot; rough: number; next: Ball }> = [];
  for (let a = 0; a < 360; a += 2) {
    for (let power = 8; power <= 100; power += 8) {
      const shot = { angle: a * DEG, power };
      const next = after(ball, shot, layout);
      if (next.sunk) continue;
      const angle = toward(next, layout.cup);
      let rough = 0;
      for (let p = 8; p <= 100; p += 8) if (sinks(next, { angle, power: p }, layout)) rough++;
      layups.push({ shot, rough, next });
    }
  }
  layups.sort((a, b) => b.rough - a.rough);
  let best = { shot: ace?.shot ?? { angle: toward(ball, layout.cup), power: 50 }, value: ace ? ace.support * 5 : -1 };
  for (const { shot, next } of layups.slice(0, 24)) {
    const value = openness(next, layout);
    if (value > best.value) best = { shot, value };
  }
  return best.shot;
}

export const strongBot = (aim = 1, power = 2): Bot => {
  let fromTee: Shot | null = null;
  return (ball, layout, r) => {
    const atTee = ball.stops.length === 0;
    const shot = atTee ? (fromTee ??= plan(ball, layout)) : plan(ball, layout);
    return wobble(shot, r, aim, power);
  };
};

export interface Run { won: boolean; strokes: number; score: number; perfect: boolean }

export function play(layout: Layout, bot: Bot, r: Rand): Run {
  const ball = tee(layout);
  while (!ball.sunk && ball.stops.length < MAX_STROKES) putt(ball, bot(ball, layout, r), undefined, layout);
  const out = result({ strokes: ball.stops.length, sunk: ball.sunk });
  return { won: ball.sunk, strokes: ball.stops.length, score: out.score ?? 0, perfect: out.perfect ?? false };
}

export interface Summary {
  runs: number;
  winRate: number;
  parOrBetter: number;
  medianStrokes: number;
  medianScore: number;
  tiers: Record<string, number>;
}

export function summarize(runs: Run[]): Summary {
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tier = (x: Run) =>
    !x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  return {
    runs: runs.length,
    winRate: runs.filter((x) => x.won).length / runs.length,
    parOrBetter: runs.filter((x) => x.won && x.strokes <= 3).length / runs.length,
    medianStrokes: median(runs.map((x) => (x.won ? x.strokes : MAX_STROKES + 1))),
    medianScore: median(runs.map((x) => x.score)),
    tiers,
  };
}

export function simulate(puzzle: Puzzle, bot: () => Bot, runs: number, seed: number): Summary {
  const layout = layoutOf(puzzle);
  const r = rng(seed);
  const b = bot();
  return summarize(Array.from({ length: runs }, () => play(layout, b, r)));
}
