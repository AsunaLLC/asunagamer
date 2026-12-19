import { describe, expect, it } from "vitest";
import playtest from "../../../content/levels/purrcession.json";
import { contentKeys, parsePuzzle, type Puzzle, truths } from "./content";
import {
  accuracy,
  accuracyScore,
  CHANCE_ACCURACY,
  check,
  checksLeft,
  GOOD_ACCURACY,
  isFinished,
  markOf,
  marks,
  movePin,
  newState,
  pinAccuracy,
  restoreState,
  resultOf,
  type State,
} from "./logic";

const raw = playtest.levels[0]!.puzzle;
const P = parsePuzzle(raw);
const T = truths(P);
const ORDER = [2, 0, 3, 1];

function placed(pins: number[], puzzle: Puzzle = P): State {
  let s = newState();
  pins.forEach((m, i) => (s = movePin(s, i, m, puzzle)));
  return s;
}

describe("parsePuzzle", () => {
  it("accepts the levels", () => {
    for (const l of playtest.levels) expect(() => parsePuzzle(l.puzzle)).not.toThrow();
  });
  const event = raw.events[0]!;
  it.each([
    ["no events", { ...raw, events: [] }],
    ["too few months", { ...raw, values: raw.values.slice(0, 200) }],
    ["a non-number value", { ...raw, values: [...raw.values.slice(1), "7"] }],
    ["a flat line", { ...raw, values: raw.values.map(() => 5) }],
    ["a bad start month", { ...raw, start: "1990-13" }],
    ["a year in a label", { ...raw, events: [{ ...event, label: "The 2008 crash" }, ...raw.events.slice(1)] }],
    ["an abbreviated year", { ...raw, events: [{ ...event, label: "The crash of '08" }, ...raw.events.slice(1)] }],
    ["an event outside the chart", { ...raw, events: [{ ...event, month: "1989-06" }, ...raw.events.slice(1)] }],
    ["an event on the edge", { ...raw, events: [{ ...event, month: "1990-03" }, ...raw.events.slice(1)] }],
    ["events too close together", { ...raw, events: [{ ...event, month: "2019-06" }, ...raw.events.slice(1)] }],
    ["a repeated article", { ...raw, events: [{ ...event, wiki: raw.events[1]!.wiki }, ...raw.events.slice(1)] }],
  ])("rejects %s", (_, bad) => {
    expect(() => parsePuzzle(bad)).toThrow();
  });
  it("keys the answer by the dated events, not their order", () => {
    const shuffled = parsePuzzle({ ...raw, events: [...raw.events].reverse() });
    expect(contentKeys(shuffled)).toEqual(contentKeys(P));
  });
});

describe("marks and accuracy", () => {
  it("marks right within 6 months, close within 2 years, else off", () => {
    expect([0, 6, 7, 24, 25].map(markOf)).toEqual(["right", "right", "close", "close", "off"]);
  });
  it("scores 100 within a month, then 4 less a month, down to 0", () => {
    expect([0, 1, 2, 6, 12, 26, 60].map(pinAccuracy)).toEqual([100, 100, 96, 80, 56, 0, 0]);
  });
  it("averages the four pins", () => {
    expect(accuracy(T.map((t, i) => t + [0, 2, -6, 30][i]!), P)).toBe(Math.round((100 + 96 + 80 + 0) / 4));
  });
  it("maps the chance line to 0 and Good to 60", () => {
    expect(accuracyScore(CHANCE_ACCURACY)).toBe(0);
    expect(accuracyScore(CHANCE_ACCURACY + 1)).toBeGreaterThanOrEqual(1);
    expect(accuracyScore(GOOD_ACCURACY)).toBe(60);
    expect(accuracyScore(100)).toBe(100);
  });
});

describe("play", () => {
  it("refuses a check until every pin is placed", () => {
    const s = movePin(newState(), 0, 10, P);
    expect(check(s)).toBeNull();
  });
  it("keeps pins on the chart", () => {
    const s = movePin(movePin(newState(), 0, -5, P), 1, 99999, P);
    expect(s.pins.slice(0, 2)).toEqual([0, P.values.length - 1]);
  });
  it("finishes on the second check and then ignores moves", () => {
    let s = check(placed(T))!;
    expect(isFinished(s)).toBe(false);
    expect(checksLeft(s)).toBe(1);
    expect(resultOf(s, P, ORDER)).toBeNull();
    s = check(movePin(s, 0, T[0]! + 3, P))!;
    expect(isFinished(s)).toBe(true);
    expect(movePin(s, 0, 0, P)).toBe(s);
    expect(check(s)).toBeNull();
  });
  it("grades only the final check", () => {
    const first = check(placed(T.map((t) => t + 40)))!;
    const s = check({ ...first, pins: [...T] })!;
    const r = resultOf(s, P, ORDER)!;
    expect(r).toMatchObject({ outcome: "won", score: 100, perfect: true, tries: 2, scoreLabel: "100% accuracy" });
  });
  it("loses at the chance line, with a score of 0", () => {
    const s = check(check(placed(T.map((t) => t + 40)))!)!;
    expect(resultOf(s, P, ORDER)).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "0% accuracy" });
  });
  it("shares each check's marks in card order, without the answer", () => {
    const first = check(placed(T.map((t, i) => t + [0, 10, 40, 3][i]!)))!;
    const s = check({ ...first, pins: [...T] })!;
    const body = resultOf(s, P, ORDER)!.shareBody;
    expect(marks(first.checks[0]!, P)).toEqual(["right", "close", "off", "right"]);
    expect(body).toBe("🐾 ⬛🟪🟪🟧 > 🟪🟪🟪🟪");
    for (const e of P.events) {
      expect(body).not.toContain(e.label);
      expect(body).not.toContain(e.month.slice(0, 4));
    }
  });
});

describe("restoreState", () => {
  it.each([null, 7, "x", [], { pins: "no" }, { checks: [[1, 2]] }])("starts fresh from junk %j", (junk) => {
    expect(restoreState(junk, P)).toEqual(newState());
  });
  it("keeps valid pins and checks, drops bad ones", () => {
    const s = restoreState({ pins: [1, -1, 3.5, 400], checks: [[1, 2, 3, 4], [1, 2, 3, 99999], [5, 6, 7, 8]] }, P);
    expect(s.pins).toEqual([1, null, null, 400]);
    expect(s.checks).toEqual([[1, 2, 3, 4]]);
  });
  it("round-trips a finished game", () => {
    const s = check(check(placed(T))!)!;
    expect(restoreState(JSON.parse(JSON.stringify(s)), P)).toEqual(s);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) =>
    d.puzzles.filter((p) => p.game === "purrcession").map((p) => [file, p] as const),
  );
  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => expect(() => parsePuzzle(day.puzzle)).not.toThrow());
});
