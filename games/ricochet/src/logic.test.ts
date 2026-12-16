import { describe, expect, it } from "vitest";
import { DEMO_SHOT, DEMO_TABLE } from "./demo";
import { contentKeys, layoutOf, parsePuzzle, qualityProblems } from "./content";
import { bounce as bounceOn, FRICTION, initial as initialOn, scoreOf as scoreOfN, WIN_AT } from "./logic";
import type { Shot } from "@purrhaps/play/motion";

const PUZZLE = parsePuzzle({
  start: { x: 150, y: 432 },
  prints: [
    { x: 45, y: 49 }, { x: 168, y: 76 }, { x: 251, y: 41 },
    { x: 91, y: 146 }, { x: 239, y: 158 }, { x: 40, y: 236 },
    { x: 151, y: 213 }, { x: 262, y: 260 }, { x: 105, y: 296 },
    { x: 207, y: 339 }, { x: 48, y: 390 }, { x: 255, y: 427 },
  ],
});
const BOARD = layoutOf(PUZZLE);
const initial = () => initialOn(BOARD);
type Ball = ReturnType<typeof initial>;
const bounce = (ball: Ball, shot: Shot, capture?: (b: Ball) => void) => bounceOn(ball, shot, capture, BOARD);
const scoreOf = (hits: number) => scoreOfN(hits, 12);

describe("the payload", () => {
  it("rejects tables without twelve well-spaced prints", () => {
    expect(() => parsePuzzle({ ...PUZZLE, prints: PUZZLE.prints.slice(1) })).toThrow(/exactly 12/);
    expect(() => parsePuzzle({ ...PUZZLE, prints: [{ x: 50, y: 60 }, ...PUZZLE.prints.slice(1)] })).not.toThrow();
    expect(() => parsePuzzle({ ...PUZZLE, prints: [PUZZLE.prints[0], { x: 50, y: 60 }, ...PUZZLE.prints.slice(2)] })).toThrow(/overlaps/);
    expect(() => parsePuzzle({ ...PUZZLE, start: { x: 150, y: 479 } })).toThrow(/inside/);
    expect(() => parsePuzzle({ seed: 7 })).toThrow();
  });

  it("accepts optional thick felt within bounds and keeps the standard felt when omitted", () => {
    expect(parsePuzzle({ ...PUZZLE, friction: 260 }).friction).toBe(260);
    expect(PUZZLE).not.toHaveProperty("friction");
    for (const friction of [100, 401, 260.5, "260"]) expect(() => parsePuzzle({ ...PUZZLE, friction })).toThrow(/friction/);
    expect(contentKeys(parsePuzzle({ ...PUZZLE, friction: 260 })).answer).not.toBe(contentKeys(PUZZLE).answer);
  });

  // An exhaustive shot search: well under a second alone, but CI runs every package's tests at once.
  it("passes the quality gate: a full clear is possible", { timeout: 60_000 }, () => {
    expect(qualityProblems(PUZZLE)).toEqual([]);
  });

  it("keys content by the start and print positions", () => {
    expect(contentKeys(PUZZLE).options).toHaveLength(12);
  });
});

const degrees = (d: number) => d * Math.PI / 180;

it("banks through multiple targets and counts repeated passes only once", () => {
  const ball = initial();
  bounce(ball, { angle: degrees(-67), power: 100 });
  expect(ball.hits.size).toBe(11);
  const vertical = initial();
  bounce(vertical, { angle: -Math.PI / 2, power: 100 });
  expect(vertical.hits.size).toBe(2);
  expect(vertical.walls).toBeGreaterThan(0);
});

it("can clear every paw print, so a full clear is the perfect score", () => {
  // 57 taps of the counterclockwise button from the default aim, at full power.
  const ball = initial();
  bounce(ball, { angle: -Math.PI / 2 - 57 * Math.PI / 720, power: 100 });
  expect(ball.hits.size).toBe(BOARD.prints.length);
});

it("rolls the yarn shorter on thicker felt, and the same as before on standard felt", () => {
  const shot = { angle: degrees(-67), power: 100 };
  const standard = initial();
  bounce(standard, shot);
  const same = initialOn({ ...BOARD, friction: FRICTION });
  bounceOn(same, shot, undefined, { ...BOARD, friction: FRICTION });
  expect(same.path).toEqual(standard.path);
  const thick = initialOn({ ...BOARD, friction: 260 });
  bounceOn(thick, shot, undefined, { ...BOARD, friction: 260 });
  expect(thick.path.length).toBeLessThan(standard.path.length * .6);
});

it("records the path from the launch spot to where the ball stops, inside the table", () => {
  const ball = initial();
  const frames: number[] = [];
  bounce(ball, { angle: degrees(-67), power: 60 }, (frame) => frames.push(frame.path.length));
  expect(ball.path[0]).toEqual(BOARD.start);
  expect(ball.path.at(-1)).toEqual({ x: ball.x, y: ball.y });
  expect(frames.every((n, i) => i === 0 || n > frames[i - 1]!)).toBe(true);
  for (const p of ball.path) {
    expect(p.x).toBeGreaterThanOrEqual(10);
    expect(p.x).toBeLessThanOrEqual(BOARD.width - 10);
    expect(p.y).toBeGreaterThanOrEqual(10);
    expect(p.y).toBeLessThanOrEqual(BOARD.height - 10);
  }
});

it("demos a winning shot that still misses some prints", () => {
  const ball = initialOn(DEMO_TABLE);
  bounceOn(ball, DEMO_SHOT, undefined, DEMO_TABLE);
  expect(ball.hits.size).toBe(WIN_AT);
  expect(ball.walls).toBeGreaterThanOrEqual(2);
});

describe("scoreOf", () => {
  it("scores the share of prints hit and wins from five", () => {
    expect(scoreOf(12)).toMatchObject({ outcome: "won", score: 100, perfect: true, scoreLabel: "12 of 12 paw prints" });
    expect(scoreOf(11)).toMatchObject({ outcome: "won", score: 92, perfect: false });
    expect(scoreOf(5)).toMatchObject({ outcome: "won", score: 42, scoreLabel: "5 of 12 paw prints" });
    expect(scoreOf(4)).toMatchObject({ outcome: "lost", score: 33 });
    expect(scoreOf(0)).toMatchObject({ outcome: "lost", score: 0, perfect: false });
  });

  it("shares a sorted bar without revealing which prints were hit or repeating the label", () => {
    expect(scoreOf(7).shareBody).toBe("🟪🟪🟪🟪🟪🟪🟪⬛⬛⬛⬛⬛\n🧶 Banked it past Mewtex. 🐾");
    expect(scoreOf(4).shareBody).toBe("🟪🟪🟪🟪⬛⬛⬛⬛⬛⬛⬛⬛\n🧶 Mewtex keeps the yarn. 😼");
    expect(scoreOf(12).shareBody).toMatch(/^🟪{12}\n🧶 Every paw print lit/u);
    for (let hits = 0; hits <= 12; hits++) expect(scoreOf(hits).shareBody).not.toContain("paw prints");
  });
});
