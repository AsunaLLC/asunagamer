import { describe, expect, it } from "vitest";
import { DEMO_SHOT, DEMO_TABLE } from "./demo";
import { BOARD, bounce, initial, scoreOf, WIN_AT } from "./logic";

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
  const ball = initial(DEMO_TABLE);
  bounce(ball, DEMO_SHOT, undefined, DEMO_TABLE);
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
