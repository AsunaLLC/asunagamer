import { describe, expect, it } from "vitest";
import {
  COURSE, MAX_STROKES, PAR, perfect, putt, result, type Round, score, scoreLabel, scorecard, shareBody, tee, toPar,
} from "./logic";

const toward = (from: { x: number; y: number }, to: { x: number; y: number }) => Math.atan2(to.y - from.y, to.x - from.x);
const round = (strokes: number, sunk = true): Round => ({ strokes, sunk });

describe("the course", () => {
  it("blocks a straight putt but permits a banked hole in one", () => {
    const straight = tee();
    putt(straight, { angle: -Math.PI / 2, power: 66 });
    expect(straight.sunk).toBe(false);
    const bank = tee();
    let reachedRail = false;
    putt(bank, { angle: -72 * Math.PI / 180, power: 66 }, (b) => {
      if (b.x >= 284 || b.x <= 16) reachedRail = true;
    });
    expect(reachedRail).toBe(true);
    expect(bank.sunk).toBe(true);
    expect(bank.stops).toEqual([COURSE.cup]);
  });

  it("can be beaten under par without the bank shot: lay up left, then straight at the cup", () => {
    const ball = tee();
    putt(ball, { angle: Math.PI, power: 25 });
    expect(ball.sunk).toBe(false);
    putt(ball, { angle: toward(ball, COURSE.cup), power: 49 });
    expect(ball.sunk).toBe(true);
    expect(ball.stops).toHaveLength(2);
    expect(perfect({ strokes: ball.stops.length, sunk: ball.sunk })).toBe(true);
  });

  it("records where each stroke stops and how far it left the ball", () => {
    const ball = tee();
    putt(ball, { angle: Math.PI, power: 25 });
    const card = scorecard(ball);
    expect(card).toMatchObject({ par: PAR, strokes: 1, sunk: false, toPar: "—" });
    expect(card.leaves[0]).toBeGreaterThan(10);
    putt(ball, { angle: toward(ball, COURSE.cup), power: 49 });
    expect(scorecard(ball)).toMatchObject({ strokes: 2, sunk: true, toPar: "−1", label: "2 strokes · one under par" });
    expect(scorecard(ball).leaves[1]).toBeNull();
  });
});

describe("scoring", () => {
  it("names every finish relative to par", () => {
    expect(scoreLabel(round(1))).toBe("1 stroke · hole in one");
    expect(scoreLabel(round(2))).toBe("2 strokes · one under par");
    expect(scoreLabel(round(3))).toBe("3 strokes · on par");
    expect(scoreLabel(round(6))).toBe("6 strokes · three over par");
    expect(scoreLabel(round(MAX_STROKES, false))).toBe("6 strokes · still batting it around");
  });

  it("maps strokes to the shared 0–100 tiers", () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => score(round(n)))).toEqual([100, 100, 80, 60, 40, 20]);
    expect(score(round(6, false))).toBe(0);
  });

  it("counts beating par as perfect, hole in one or not", () => {
    expect(perfect(round(1))).toBe(true);
    expect(perfect(round(2))).toBe(true);
    expect(perfect(round(3))).toBe(false);
    expect(perfect(round(1, false))).toBe(false);
  });

  it("writes golf-card notation", () => {
    expect([1, 2, 3, 4, 6].map((n) => toPar(round(n)))).toEqual(["−2", "−1", "E", "+1", "+3"]);
  });

  it("builds the full result payload for a win and a loss", () => {
    expect(result(round(2))).toEqual({
      outcome: "won", scoreLabel: "2 strokes · one under par", score: 100, perfect: true, shareBody: "🐾🐾⛳",
    });
    expect(result(round(3))).toMatchObject({ outcome: "won", score: 80, perfect: false });
    expect(result(round(6, false))).toMatchObject({ outcome: "lost", score: 0, perfect: false });
    for (const n of [1, 2, 3, 4, 5, 6]) {
      for (const sunk of [true, false]) {
        const { scoreLabel: label, shareBody: body } = result(round(n, sunk));
        expect(label!.length).toBeLessThanOrEqual(80);
        expect(body.length).toBeLessThanOrEqual(600);
      }
    }
  });

  it("shares a paw per stroke and nothing about the line taken", () => {
    expect(shareBody(round(2))).toBe("🐾🐾⛳");
    expect(shareBody(round(6, false))).toBe("🐾🐾🐾🐾🐾🐾🧶");
  });
});

describe("the intro's practice hole", () => {
  it("bounces the straight putt off the yarn, then banks in for one under", async () => {
    const { BANK, BLOCKED, PRACTICE } = await import("./demo");
    const ball = tee(PRACTICE);
    putt(ball, BLOCKED, undefined, PRACTICE);
    expect(ball.sunk).toBe(false);
    expect(ball.x).toBeLessThan(PRACTICE.tee.x + 60);
    putt(ball, BANK, undefined, PRACTICE);
    expect(ball.sunk).toBe(true);
    expect(scorecard(ball, PRACTICE).label).toBe("2 strokes · one under par");
  });
});
