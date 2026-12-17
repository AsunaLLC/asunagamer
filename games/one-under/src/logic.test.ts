import { describe, expect, it } from "vitest";
import { contentKeys, layoutOf, parsePuzzle, qualityProblems } from "./content";
import {
  type Ball, MAX_STROKES, PAR, perfect, putt as puttOn, result, type Round, score, scoreLabel, scorecard as scorecardOn, scorecardLabel,
  shareBody, tee as teeOn, toPar,
} from "./logic";
import type { Shot } from "@purrhaps/play/motion";

const PUZZLE = parsePuzzle({
  tee: { x: 150, y: 424 },
  cup: { x: 150, y: 56 },
  yarn: [
    { x: 150, y: 240, radius: 48 },
    { x: 70, y: 139, radius: 30 },
    { x: 230, y: 341, radius: 30 },
  ],
});
const COURSE = layoutOf(PUZZLE);
const tee = () => teeOn(COURSE);
const putt = (ball: Ball, shot: Shot, capture?: (b: Ball) => void) => puttOn(ball, shot, capture, COURSE);
const scorecard = (ball: Ball) => scorecardOn(ball, COURSE);

describe("the payload", () => {
  it("rejects holes off the green, too short, or with yarn on the cup", () => {
    expect(() => parsePuzzle({ ...PUZZLE, cup: { x: 150, y: 2 } })).toThrow(/inside/);
    expect(() => parsePuzzle({ ...PUZZLE, cup: { x: 150, y: 300 } })).toThrow(/250px/);
    expect(() => parsePuzzle({ ...PUZZLE, yarn: [{ x: 150, y: 80, radius: 30 }] })).toThrow(/sits on the cup/);
    expect(() => parsePuzzle({ ...PUZZLE, yarn: [] })).toThrow(/1–5/);
    expect(() => parsePuzzle({ seed: 5 })).toThrow();
  });

  it("passes the quality gate, and flags an open green", () => {
    expect(qualityProblems(PUZZLE)).toEqual([]);
    const open = parsePuzzle({ ...PUZZLE, yarn: [{ x: 40, y: 240, radius: 20 }] });
    expect(qualityProblems(open).join()).toMatch(/straight putt/);
  });

  it("keys content by tee, cup and yarn", () => {
    expect(contentKeys(PUZZLE)).toEqual({ answer: "tee 150,424 cup 150,56", options: ["150,240 r48", "70,139 r30", "230,341 r30"] });
  });
});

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
    expect(scorecardLabel(round(1))).toBe("1 stroke · hole in one");
    expect(scorecardLabel(round(2))).toBe("2 strokes · one under par");
    expect(scorecardLabel(round(3))).toBe("3 strokes · on par");
    expect(scorecardLabel(round(6))).toBe("6 strokes · three over par");
    expect(scorecardLabel(round(MAX_STROKES, false))).toBe("6 strokes · still batting it around");
    // The result line is the plain par format.
    expect(scoreLabel(round(1))).toBe("1 stroke · par 3");
    expect(scoreLabel(round(4))).toBe("4 strokes · par 3");
    expect(scoreLabel(round(MAX_STROKES, false))).toBe("Out of tries");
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
      outcome: "won", scoreLabel: "2 strokes · par 3", score: 100, perfect: true, shareBody: "🐾🐾⛳",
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
    const ball = teeOn(PRACTICE);
    puttOn(ball, BLOCKED, undefined, PRACTICE);
    expect(ball.sunk).toBe(false);
    expect(ball.x).toBeLessThan(PRACTICE.tee.x + 60);
    puttOn(ball, BANK, undefined, PRACTICE);
    expect(ball.sunk).toBe(true);
    expect(scorecardOn(ball, PRACTICE).label).toBe("2 strokes · one under par");
  });
});
