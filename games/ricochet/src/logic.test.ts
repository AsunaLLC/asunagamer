import { describe, expect, it } from "vitest";
import { contentKeys, layoutOf, parsePuzzle, qualityProblems, shotOf } from "./content";
import { DEMO_SHOTS, DEMO_TABLE } from "./demo";
import { bounce, initial, type Layout, playAll, scoreOf, SHOTS, WIN_AT } from "./logic";

const days = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
);
const RAW = days.flatMap((d) => d.puzzles).find((p) => p.game === "ricochet")!.puzzle as Record<string, unknown>;
const PUZZLE = parsePuzzle(RAW);
const up = { angle: -Math.PI / 2, power: 40 };
const lane = (prints: Layout["prints"]): Layout => ({ width: 300, height: 480, start: { x: 150, y: 440 }, prints });

describe("the payload", () => {
  it("needs twelve well-spaced prints and Mewtex's route of 1 to 4 shots", () => {
    expect(() => parsePuzzle({ ...RAW, prints: PUZZLE.prints.slice(1) })).toThrow(/exactly 12/);
    expect(() => parsePuzzle({ ...RAW, prints: [PUZZLE.prints[0], PUZZLE.prints[0], ...PUZZLE.prints.slice(2)] })).toThrow(/overlaps/);
    expect(() => parsePuzzle({ ...RAW, start: { x: 150, y: 479 } })).toThrow(/inside/);
    expect(() => parsePuzzle({ ...RAW, route: undefined })).toThrow(/route/);
    expect(() => parsePuzzle({ ...RAW, route: [] })).toThrow(/1 to 4/);
    expect(() => parsePuzzle({ ...RAW, route: Array(5).fill({ angle: 0, power: 50 }) })).toThrow(/1 to 4/);
    expect(() => parsePuzzle({ ...RAW, route: [{ angle: 0, power: 0 }] })).toThrow(/route shot 1/);
    expect(() => parsePuzzle({ seed: 7 })).toThrow();
  });

  it("accepts optional thick felt within bounds", () => {
    expect(parsePuzzle({ ...RAW, friction: 260 }).friction).toBe(260);
    for (const friction of [100, 401, 260.5, "260"]) expect(() => parsePuzzle({ ...RAW, friction })).toThrow(/friction/);
    const { friction: _, ...standard } = RAW;
    expect(contentKeys(parsePuzzle({ ...standard, friction: 260 })).answer).not.toBe(contentKeys(parsePuzzle(standard)).answer);
  });

  it("passes the quality gate only when Mewtex's route lights every print", () => {
    expect(qualityProblems(PUZZLE)).toEqual([]);
    expect(qualityProblems({ ...PUZZLE, route: PUZZLE.route.slice(0, 1) })[0]).toMatch(/lights \d+ of 12/);
  });
});

describe("the rules", () => {
  it("lights prints only in number order", () => {
    // Print 2 sits on the straight-up lane, print 1 is off it: nothing lights.
    const out = initial(lane([{ x: 40, y: 200 }, { x: 150, y: 300 }]));
    bounce(out, up, undefined, lane([{ x: 40, y: 200 }, { x: 150, y: 300 }]));
    expect(out.lit).toBe(0);
    // Both on the lane, in order: both light.
    const inOrder = lane([{ x: 150, y: 300 }, { x: 150, y: 200 }]);
    expect(playAll(inOrder, [up]).lit).toBe(2);
    // On the lane but numbered against the direction of travel: only print 1 lights.
    expect(playAll(lane([{ x: 150, y: 200 }, { x: 150, y: 300 }]), [{ angle: -Math.PI / 2, power: 20 }]).lit).toBe(0);
  });

  it("starts each shot where the last one stopped and records one path per shot", () => {
    const ball = playAll(layoutOf(PUZZLE), PUZZLE.route.slice(0, 2).map(shotOf));
    expect(ball.paths).toHaveLength(2);
    expect(ball.paths[0]![0]).toEqual(PUZZLE.start);
    expect(ball.paths[1]![0]).toEqual(ball.paths[0]!.at(-1));
    expect(ball.paths[1]!.at(-1)).toEqual({ x: ball.x, y: ball.y });
    expect(ball.perShot.reduce((a, b) => a + b, 0)).toBe(ball.lit);
    for (const p of ball.paths.flat()) {
      expect(p.x).toBeGreaterThanOrEqual(10);
      expect(p.x).toBeLessThanOrEqual(290);
      expect(p.y).toBeGreaterThanOrEqual(10);
      expect(p.y).toBeLessThanOrEqual(470);
    }
  });

  it("clears the queued board with Mewtex's route in at most four shots", () => {
    expect(PUZZLE.route.length).toBeLessThanOrEqual(SHOTS);
    expect(playAll(layoutOf(PUZZLE), PUZZLE.route.map(shotOf)).lit).toBe(12);
  });

  it("demos shot 1 lighting 1 to 3 after rolling over print 4, then shot 2 lighting 4 and 5", () => {
    const one = playAll(DEMO_TABLE, DEMO_SHOTS.slice(0, 1));
    expect(one.lit).toBe(3);
    expect(one.paths[0]!.some((p) => Math.hypot(p.x - DEMO_TABLE.prints[3]!.x, p.y - DEMO_TABLE.prints[3]!.y) < 29)).toBe(true);
    const two = playAll(DEMO_TABLE, DEMO_SHOTS);
    expect(two.lit).toBe(5);
    expect(two.walls).toBeGreaterThanOrEqual(3);
  });
});

describe("scoreOf", () => {
  it("scores the prints lit above the chance line and clears from four", () => {
    expect(scoreOf(12, 12)).toMatchObject({ outcome: "won", score: 100, perfect: true, scoreLabel: "12/12 paw prints" });
    expect(scoreOf(11, 12)).toMatchObject({ outcome: "won", score: 89, perfect: false });
    expect(scoreOf(7, 12)).toMatchObject({ outcome: "won", score: 44, scoreLabel: "7/12 paw prints" });
    expect(scoreOf(WIN_AT, 12)).toMatchObject({ outcome: "won", score: 11, scoreLabel: "4/12 paw prints" });
    expect(scoreOf(WIN_AT - 1, 12)).toMatchObject({ outcome: "lost", score: 0 });
    expect(scoreOf(0, 12)).toMatchObject({ outcome: "lost", score: 0, perfect: false });
  });

  it("shares prints per shot without revealing which prints or the shots", () => {
    expect(scoreOf(7, 12, [3, 0, 2, 2]).shareBody).toBe("🟪🟪🟪 · ⬜ · 🟪🟪 · 🟪🟪\n🧶 Banked it past Mewtex. 🐾");
    expect(scoreOf(3, 12, [1, 2]).shareBody).toBe("🟪 · 🟪🟪\n🧶 Mewtex keeps the yarn. 😼");
    expect(scoreOf(12, 12, [4, 4, 4]).shareBody).toMatch(/^(🟪{4} · ){2}🟪{4}\n🧶 Every paw print, in order/u);
  });
});
