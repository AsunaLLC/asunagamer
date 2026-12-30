import { describe, expect, it } from "vitest";
import levelsFile from "../../../content/levels/sell-the-mews.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import {
  allPlans,
  analyse,
  finalMoney,
  holdingAt,
  isValidPuzzle,
  moneySeries,
  percentOf,
  playChapter,
  type Puzzle,
  puzzleProblem,
  randomPlans,
  restoreState,
  resultOf,
  reviewMoves,
  scoreFor,
  type State,
} from "./logic";

const months = Array.from({ length: 24 }, (_, i) => `${2010 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
// Up to month 5, a crash to month 12, then a recovery.
const close = [10, 11, 12, 14, 16, 20, 18, 14, 10, 8, 6, 5, 4, 5, 6, 7, 9, 10, 12, 14, 16, 18, 20, 22];
const h = (m: number, text: string, tone: "good" | "bad" | "neutral" = "neutral") => ({
  month: months[m]!,
  text,
  tone,
  source: "https://en.wikipedia.org/wiki/Example",
});
const P: Puzzle = {
  company: "Example Co",
  months,
  close,
  chapters: [
    [h(2, "A launch", "good"), h(5, "Record quarter", "good"), h(7, "A warning", "bad")],
    [h(9, "Layoffs", "bad"), h(12, "New boss", "neutral"), h(14, "A deal", "good")],
    [h(17, "Big order", "good"), h(20, "Lawsuit", "bad"), h(22, "Expansion", "good")],
  ],
  priceSource: "Made up for tests",
  rules: 2,
};
const play = (...chapters: number[][]): State => chapters.reduce<State>((s, picks) => playChapter(s, P, picks)!, { chapters: [] });

describe("puzzle validation", () => {
  it("accepts a well-formed story", () => expect(puzzleProblem(P)).toBeNull());
  const bad: [string, unknown][] = [
    ["not an object", 3],
    ["short story", { ...P, months: months.slice(0, 21), close: close.slice(0, 21) }],
    ["months not divisible", { ...P, months: months.slice(0, 23), close: close.slice(0, 23) }],
    ["gap in months", { ...P, months: [...months.slice(0, 5), "2010-07", ...months.slice(6)] }],
    ["price count", { ...P, close: close.slice(1) }],
    ["zero price", { ...P, close: [0, ...close.slice(1)] }],
    ["two chapters", { ...P, chapters: P.chapters.slice(0, 2) }],
    ["too few headlines", { ...P, chapters: [P.chapters[0]!.slice(0, 2), P.chapters[1], P.chapters[2]] }],
    ["headline outside its chapter", { ...P, chapters: [[...P.chapters[0]!.slice(0, 2), h(9, "Elsewhere")], P.chapters[1], P.chapters[2]] }],
    ["first month", { ...P, chapters: [[h(0, "Day one"), ...P.chapters[0]!.slice(1)], P.chapters[1], P.chapters[2]] }],
    ["last month", { ...P, chapters: [P.chapters[0], P.chapters[1], [...P.chapters[2]!.slice(0, 2), h(23, "The end")]] }],
    ["out of order", { ...P, chapters: [[P.chapters[0]![1], P.chapters[0]![0], P.chapters[0]![2]], P.chapters[1], P.chapters[2]] }],
    ["long text", { ...P, chapters: [[h(2, "x".repeat(61)), ...P.chapters[0]!.slice(1)], P.chapters[1], P.chapters[2]] }],
    ["repeated text", { ...P, chapters: [P.chapters[0], [h(9, "A launch"), ...P.chapters[1]!.slice(1)], P.chapters[2]] }],
    ["bad tone", { ...P, chapters: [[{ ...h(2, "A launch"), tone: "great" }, ...P.chapters[0]!.slice(1)], P.chapters[1], P.chapters[2]] }],
    ["no source", { ...P, chapters: [[{ ...h(2, "A launch"), source: "" }, ...P.chapters[0]!.slice(1)], P.chapters[1], P.chapters[2]] }],
  ];
  it.each(bad)("rejects %s", (_, raw) => {
    expect(isValidPuzzle(raw)).toBe(false);
    expect(() => parsePuzzle(raw)).toThrow();
  });
});

describe("money", () => {
  it("holding tracks the share price", () => {
    expect(finalMoney(P, [])).toBeCloseTo(220);
    expect(moneySeries(P, [])[5]).toBeCloseTo(200);
  });
  it("a move trades at its month's close", () => {
    // Sell at month 5 (price 20): money stays 200 until buying back at month 12 (price 4), then rides 4 -> 22.
    const s = moneySeries(P, [5, 12]);
    expect(s[5]).toBeCloseTo(200);
    expect(s[12]).toBeCloseTo(200);
    expect(s[23]).toBeCloseTo(1100);
    expect(holdingAt([5, 12], 5)).toBe(true);
    expect(holdingAt([5, 12], 6)).toBe(false);
    expect(holdingAt([5, 12], 13)).toBe(true);
  });
});

describe("analysis", () => {
  const a = analyse(P);
  it("finds the best plan of every legal plan", () => {
    const best = Math.max(...allPlans(P).map((plan) => finalMoney(P, plan)));
    expect(a.best).toBeCloseTo(best);
    expect(a.bestPlan).toEqual([5, 12]);
  });
  it("random plans are a full probability distribution", () => {
    const total = randomPlans(P).reduce((n, r) => n + r.weight, 0);
    expect(total).toBeCloseTo(1, 9);
  });
  it("puts at least 90% of random plans at or below the chance line", () => {
    const below = randomPlans(P)
      .filter((r) => percentOf(finalMoney(P, r.plan), a.best) <= a.chancePercent)
      .reduce((n, r) => n + r.weight, 0);
    expect(below).toBeGreaterThanOrEqual(0.9);
  });
  it("scores 0 at the chance line, 60 at Good, 100 at the best", () => {
    expect(scoreFor(a.chancePercent, a)).toBe(0);
    expect(scoreFor(a.chancePercent + 1, a)).toBeGreaterThanOrEqual(1);
    expect(scoreFor(a.goodPercent, a)).toBe(60);
    expect(scoreFor(100, a)).toBe(100);
  });
});

describe("chapters", () => {
  it("rejects too many moves, repeats and bad indices", () => {
    expect(playChapter({ chapters: [] }, P, [0, 0])).toBeNull();
    expect(playChapter({ chapters: [] }, P, [3])).toBeNull();
    expect(playChapter({ chapters: [] }, P, [-1])).toBeNull();
    // No practical move cap: a move on every headline is allowed.
    expect(playChapter({ chapters: [[0, 1, 2]] }, P, [0, 1, 2])).not.toBeNull();
    expect(playChapter(play([], [], []), P, [])).toBeNull();
  });
  it("sorts picks and never mutates the old state", () => {
    const s0: State = { chapters: [] };
    const s1 = playChapter(s0, P, [2, 0])!;
    expect(s1.chapters).toEqual([[0, 2]]);
    expect(s0.chapters).toEqual([]);
  });
  it("restores only chapters that replay legally", () => {
    expect(restoreState(null, P)).toEqual({ chapters: [] });
    expect(restoreState({ chapters: "x" }, P)).toEqual({ chapters: [] });
    expect(restoreState({ chapters: [[1], [0, "a"]] }, P)).toEqual({ chapters: [[1]] });
    expect(restoreState({ chapters: [[1], [0, 1, 2]] }, P)).toEqual({ chapters: [[1], [0, 1, 2]] });
    expect(restoreState({ chapters: [[1], [0, 1, 7]] }, P)).toEqual({ chapters: [[1]] });
    expect(restoreState({ chapters: [[], [], [], [1]] }, P)).toEqual({ chapters: [[], [], []] });
  });
});

describe("results", () => {
  it("is null until the last chapter is played", () => {
    expect(resultOf(play([], []), P)).toBeNull();
  });
  it("the best run is Purrfect", () => {
    const r = resultOf(play([1], [1], []), P)!;
    expect(r).toMatchObject({ outcome: "won", score: 100, perfect: true, tries: 3, scoreLabel: "100% of best run" });
  });
  it("holding is Knocked off when it is no better than chance", () => {
    const r = resultOf(play([], [], []), P)!;
    expect(r.outcome).toBe("lost");
    expect(r.score).toBe(0);
    expect(r.perfect).toBe(false);
  });
  it("selling at the top but buying back late still clears", () => {
    const r = resultOf(play([1], [], [0]), P)!;
    expect(r.outcome).toBe("won");
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThan(100);
  });
  it("shares no company, dates or headlines", () => {
    const r = resultOf(play([1], [1], []), P)!;
    expect(r.shareBody.length).toBeLessThanOrEqual(600);
    for (const word of ["Example", "2010", "2011", "launch", "$"]) expect(r.shareBody).not.toContain(word);
  });
  it("judges each move on what the price did next", () => {
    const moves = reviewMoves(P, [5, 12, 22]);
    expect(moves.map((m) => [m.kind, m.verdict])).toEqual([
      ["sell", "right"],
      ["buy", "right"],
      ["sell", "wrong"],
    ]);
    expect(reviewMoves(P, [2])[0]!.verdict).toBe("wrong");
  });
});

describe("original rules (stories without rules: 2)", () => {
  const legacy: Puzzle = { ...P, rules: undefined };
  it("keep a three-move budget", () => {
    expect(playChapter({ chapters: [[0, 1]] }, legacy, [0])).not.toBeNull();
    expect(playChapter({ chapters: [[0, 1, 2]] }, legacy, [0])).toBeNull();
    expect(restoreState({ chapters: [[1], [0, 1, 2]] }, legacy)).toEqual({ chapters: [[1]] });
  });
  it("pad the share card to three moves", () => {
    expect(resultOf(play([1], [1], []), legacy)!.shareBody.split("\n")[0]).toBe("📉📈 🟪🟪⬛");
    expect(resultOf(play([1], [1], []), P)!.shareBody.split("\n")[0]).toBe("📉📈 🟪🟪");
  });
});

describe("content keys", () => {
  it("the story is the answer, its headlines the options", () => {
    const k = contentKeys(P);
    expect(k.answer).toBe("Example Co 2010-01 to 2011-12");
    expect(k.options).toHaveLength(9);
  });
});

describe("shipped content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const daily = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "sell-the-mews").map((p) => [file, p.puzzle] as const));
  const levels = levelsFile.levels.map((l) => [l.id, l.puzzle] as const);
  it("has at least three levels", () => expect(levels.length).toBeGreaterThanOrEqual(3));
  // Stories without `rules` keep the original rules and are checked against the original gate.
  it.each([...daily, ...levels])("%s is valid and passes the quality gate", (_, raw) => {
    const p = parsePuzzle(raw);
    expect(qualityProblems(p)).toEqual([]);
  });
  it("levels get harder in order (lower chance line is easier)", () => {
    const lines = levels.map(([, raw]) => analyse(parsePuzzle(raw)).chancePercent);
    expect([...lines].sort((a, b) => a - b)).toEqual(lines);
  });
});
