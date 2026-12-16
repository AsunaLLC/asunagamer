/**
 * The speedrun playtest boards in content/playtest/ricochet.json: each must be
 * a valid, fresh payload that passes the quality gate and the depth gate from
 * the purrhaps-game-generation skill. Numbers from a full sweep are in PLAYTEST.md.
 */
import type { Point } from "@purrhaps/play/motion";
import { describe, expect, it } from "vitest";
import { contentKeys, layoutOf, parsePuzzle, type Puzzle, qualityProblems } from "./content";
import { bounce, HIT_RADIUS, initial, WIN_AT } from "./logic";

type Playtest = { game: string; levels: { name: string; puzzle: unknown }[] };
const [playtest] = Object.values(
  import.meta.glob<Playtest>("../../../content/playtest/ricochet.json", { eager: true, import: "default" }),
);
const days = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
);
const queued = days.flatMap((d) => d.puzzles).filter((p) => p.game === "ricochet").map((p) => parsePuzzle(p.puzzle));

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hits(p: Puzzle, angle: number, power: number) {
  const layout = layoutOf(p);
  const ball = initial(layout);
  bounce(ball, { angle, power }, undefined, layout);
  return ball.hits.size;
}

const winRate = (shots: { angle: number; power: number }[], p: Puzzle) =>
  shots.filter((s) => hits(p, s.angle, s.power) >= WIN_AT).length / shots.length;

/** Best straight shot: prints within reach of a ray from the start to the first wall, before any bank. */
function straightBest({ start, prints }: Puzzle) {
  let best = 0;
  for (let a = 0; a < 720; a++) {
    const dx = Math.cos(a * Math.PI / 360), dy = Math.sin(a * Math.PI / 360);
    const reach = Math.min(
      dx > 0 ? (290 - start.x) / dx : dx < 0 ? (10 - start.x) / dx : Infinity,
      dy > 0 ? (470 - start.y) / dy : dy < 0 ? (10 - start.y) / dy : Infinity,
    );
    const near = (q: Point) => {
      const t = Math.min(reach, Math.max(0, (q.x - start.x) * dx + (q.y - start.y) * dy));
      return Math.hypot(start.x + dx * t - q.x, start.y + dy * t - q.y) <= HIT_RADIUS;
    };
    best = Math.max(best, prints.filter(near).length);
  }
  return best;
}

it("holds three named Ricochet boards", () => {
  expect(playtest?.game).toBe("ricochet");
  expect(playtest?.levels.map((l) => l.name)).toHaveLength(3);
  expect(new Set(playtest?.levels.map((l) => l.name)).size).toBe(3);
});

describe.each(playtest?.levels ?? [])("$name", ({ puzzle: raw }) => {
  const puzzle = parsePuzzle(raw);

  it("is fresh: not a board already in the daily queue", () => {
    const { answer } = contentKeys(puzzle);
    expect(queued.map((q) => contentKeys(q).answer)).not.toContain(answer);
    expect(queued.some((q) => q.start.x === puzzle.start.x && q.start.y === puzzle.start.y)).toBe(false);
  });

  // The full-clear search stops at the first hit (about a second); CI runs every package at once.
  it("passes the quality gate: a full clear is possible", { timeout: 60_000 }, () => {
    expect(qualityProblems(puzzle)).toEqual([]);
  });

  it("passes the depth gate: random, full-power and aim-at-a-print shots rarely win", { timeout: 60_000 }, () => {
    const r = rng(7);
    const random = Array.from({ length: 800 }, () => ({ angle: r() * 2 * Math.PI, power: 1 + Math.floor(r() * 100) }));
    expect(winRate(random, puzzle)).toBeLessThanOrEqual(0.1);
    const blast = Array.from({ length: 360 }, (_, a) => ({ angle: a * Math.PI / 180, power: 100 }));
    expect(winRate(blast, puzzle)).toBeLessThanOrEqual(0.4);
    const naive = puzzle.prints.flatMap((q) => Array.from({ length: 10 }, (_, k) => ({
      angle: Math.atan2(q.y - puzzle.start.y, q.x - puzzle.start.x), power: 10 + 10 * k,
    })));
    expect(winRate(naive, puzzle)).toBeLessThanOrEqual(0.4);
    // Banking is the core mechanic: no straight shot reaches the win bar.
    expect(straightBest(puzzle)).toBeLessThan(WIN_AT);
  });
});
