import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import levelFile from "../../../content/levels/tallywhisker.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import {
  ALL_STACKS,
  type Card,
  hits,
  isHit,
  isValidPuzzle,
  measurable,
  measure,
  PAR,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  scoreOf,
  secretsIn,
  shareBody,
  type Stack,
  type State,
  stackTotal,
  statusOf,
  verdictOf,
} from "./logic";

const MAX = 5;
const c = (label: string, value: number, shown = false): Card => ({ label, detail: "height", value, source: "test", shown });

// Target 100; A, D and G are shown. Hits: C+E = 63+36 = 99 and F+H = 29+73 = 102.
const puzzle: Puzzle = {
  prompt: "Match the target.",
  unit: "m",
  target: { label: "Goal", detail: "height", value: 100, source: "test" },
  cards: [c("A", 12, true), c("B", 5), c("C", 63), c("D", 40, true), c("E", 36), c("F", 29), c("G", 150, true), c("H", 73)],
};
const stack = (...labels: string[]): Stack => labels.reduce((s, l) => s | (1 << puzzle.cards.findIndex((x) => x.label === l)), 0);
const WIN = stack("C", "E");
const play = (...stacks: Stack[]): State => stacks.reduce((s, x) => measure(s, x), { measures: [] } as State);

describe("puzzle validation", () => {
  it("accepts a fair puzzle and finds its winning stacks", () => {
    expect(puzzleProblem(puzzle)).toBeNull();
    expect(hits(puzzle)).toEqual([stack("C", "E"), stack("F", "H")].sort((a, b) => a - b));
  });

  const bad: [string, (p: Puzzle) => unknown][] = [
    ["not an object", () => null],
    ["missing prompt", (p) => ({ ...p, prompt: "" })],
    ["unknown unit", (p) => ({ ...p, unit: "ft" })],
    ["seven cards", (p) => ({ ...p, cards: p.cards.slice(1) })],
    ["a zero value", (p) => ({ ...p, cards: p.cards.map((x, i) => (i === 7 ? { ...x, value: 0 } : x)) })],
    ["a missing source", (p) => ({ ...p, cards: p.cards.map((x, i) => (i === 7 ? { ...x, source: "" } : x)) })],
    ["shown not boolean", (p) => ({ ...p, cards: p.cards.map((x, i) => (i === 7 ? { ...x, shown: "yes" } : x)) })],
    ["a repeated label", (p) => ({ ...p, cards: p.cards.map((x, i) => (i === 7 ? { ...x, label: "a" } : x)) })],
    ["a card named like the target", (p) => ({ ...p, cards: p.cards.map((x, i) => (i === 7 ? { ...x, label: "Goal" } : x)) })],
    ["no winning stack", (p) => ({ ...p, target: { ...p.target, value: 1000 } })],
    ["four shown cards", (p) => ({ ...p, cards: p.cards.map((x, i) => (i === 7 ? { ...x, shown: true } : x)) })],
    ["a single card hits", (p) => ({ ...p, cards: p.cards.map((x, i) => (i === 7 ? { ...x, value: 101 } : x)) })],
    // Every value 1-10 apart: far too many stacks land near 100.
    ["too many winning stacks", (p) => ({ ...p, cards: p.cards.map((x, i) => ({ ...x, value: [10, 20, 30, 40, 25, 35, 15, 45][i]! })) })],
    // A, D and G are shown; A + D + 48 hits with one secret card.
    ["a win that needs only one secret", (p) => ({ ...p, cards: p.cards.map((x, i) => (i === 7 ? { ...x, value: 48 } : x)) })],
  ];
  it.each(bad)("rejects %s", (_, make) => {
    expect(puzzleProblem(make(puzzle))).not.toBeNull();
    expect(isValidPuzzle(make(puzzle))).toBe(false);
  });
  it("parsePuzzle throws on a bad payload", () => {
    expect(() => parsePuzzle({})).toThrow();
  });
});

describe("measuring", () => {
  it("totals a stack", () => {
    expect(stackTotal(puzzle, stack("A", "B"))).toBe(17);
    expect(secretsIn(puzzle, stack("A", "B", "C"))).toBe(2);
  });
  it("counts exactly 2% off as a hit, and just past it as a miss", () => {
    const edge = { ...puzzle, target: { ...puzzle.target, value: 50 } };
    // B + H against a target of 50, with H set so the total sits right on the edge.
    const at = (v: number) => ({ ...edge, cards: edge.cards.map((x, i) => (i === 7 ? { ...x, value: v } : x)) });
    expect(isHit(at(46), stack("B", "H"))).toBe(true); // 51: +2.0%
    expect(isHit(at(44), stack("B", "H"))).toBe(true); // 49: -2.0%
    expect(isHit(at(46.1), stack("B", "H"))).toBe(false);
  });
  it("reads a miss as over or under in whole percent, never as 2% or less", () => {
    expect(verdictOf(puzzle, stack("C", "E"))).toEqual({ kind: "hit", percent: 1 });
    expect(verdictOf(puzzle, stack("C"))).toEqual({ kind: "under", percent: 37 });
    expect(verdictOf(puzzle, stack("G"))).toEqual({ kind: "over", percent: 50 });
    const close = { ...puzzle, target: { ...puzzle.target, value: 97.5 } };
    expect(verdictOf(close, stack("C", "E"))).toEqual({ kind: "hit", percent: 1.5 });
    expect(verdictOf(close, stack("F", "H"))).toEqual({ kind: "over", percent: 5 });
    const justOut = { ...puzzle, target: { ...puzzle.target, value: 96.9 } };
    expect(verdictOf(justOut, stack("C", "E"))).toEqual({ kind: "over", percent: 3 }); // 2.17% over reads as 3%
  });
  it("refuses an empty or already measured stack", () => {
    expect(measurable(play(), 0)).toBe("empty");
    expect(measurable(play(stack("A")), stack("A"))).toBe("measured");
    expect(measurable(play(stack("A")), stack("B"))).toBe("ok");
  });
  it("never changes the state it was given", () => {
    const before = play(stack("A"));
    measure(before, stack("B"));
    expect(before.measures).toEqual([stack("A")]);
  });
});

describe("status and scoring", () => {
  it("wins on a hit, loses at the last try, plays on before", () => {
    expect(statusOf(play(stack("A")), puzzle, MAX)).toBe("playing");
    expect(statusOf(play(stack("A"), WIN), puzzle, MAX)).toBe("won");
    const five = play(...[1, 2, 3, 4, 5].map((i) => stack(puzzle.cards[i]!.label)));
    expect(statusOf(five, puzzle, MAX)).toBe("lost");
  });
  it("scores 100 at par or under, then 80 / 60 / 40", () => {
    const misses = [stack("A"), stack("B"), stack("H"), stack("A", "H")];
    const won = (n: number) => scoreOf(play(...misses.slice(0, n - 1), WIN), puzzle, MAX);
    expect(won(1)).toEqual({ score: 100, perfect: true });
    expect(won(PAR)).toEqual({ score: 100, perfect: true });
    expect(won(3)).toEqual({ score: 80, perfect: false });
    expect(won(4)).toEqual({ score: 60, perfect: false });
    expect(won(5)).toEqual({ score: 40, perfect: false });
  });
  it("scores every miss 0, however close it came", () => {
    const near = play(stack("A"), stack("B"), stack("D"), stack("G"), stack("E", "H")); // 109: 9% over
    const far = play(stack("A"), stack("B"), stack("D"), stack("G"), stack("B", "F"));
    expect(scoreOf(near, puzzle, MAX)).toEqual({ score: 0, perfect: false });
    expect(scoreOf(far, puzzle, MAX)).toEqual({ score: 0, perfect: false });
  });
  it("labels a win with par and a loss as out of tries", () => {
    expect(resultOf(play(stack("A"), stack("B"), WIN), puzzle, MAX).scoreLabel).toBe("3 measures · par 2");
    expect(resultOf(play(WIN), puzzle, MAX).scoreLabel).toBe("1 measure · par 2");
    const lost = resultOf(play(...[1, 2, 3, 4, 5].map((i) => stack(puzzle.cards[i]!.label))), puzzle, MAX);
    expect(lost.scoreLabel).toBe("Out of tries");
    expect(lost.outcome).toBe("lost");
    expect(lost.tries).toBe(5);
  });
  it("keeps the share card short, one row per measure, with no names or sizes", () => {
    const states = [play(WIN), play(stack("A"), stack("C"), WIN), play(...[1, 2, 3, 4, 5].map((i) => stack(puzzle.cards[i]!.label)))];
    for (const s of states) {
      const r = resultOf(s, puzzle, MAX);
      expect(r.shareBody.length).toBeLessThanOrEqual(600);
      expect(r.shareBody.split("\n")).toHaveLength(s.measures.length + 1);
      expect(r.shareBody).not.toMatch(/Goal|\b(A|B|C|E|F|G|H)\b|\bm\b/);
      expect(r.scoreLabel!.length).toBeLessThanOrEqual(80);
    }
    expect(shareBody(play(stack("A"), stack("E", "H"), WIN), puzzle, MAX)).toBe("🐾 Matched it with 2 things\n⬛ 88% under\n🟧 9% over\n🟪 on target");
  });
});

describe("restoreState", () => {
  it.each([null, undefined, 3, "x", [], {}, { measures: "x" }])("starts fresh from %j", (saved) => {
    expect(restoreState(saved, MAX)).toEqual({ measures: [] });
  });
  it("drops junk, repeats and out-of-range stacks, and caps at maxTries", () => {
    const saved = { measures: [0, 1, 1, 2.5, -3, ALL_STACKS + 1, "4", 4, 8, 16, 32, 64, 128] };
    expect(restoreState(saved, MAX)).toEqual({ measures: [1, 4, 8, 16, 32] });
  });
  it("stops after a winning stack", () => {
    expect(restoreState({ measures: [1, WIN, 2] }, MAX, puzzle)).toEqual({ measures: [1, WIN] });
  });
});

describe("content", () => {
  it("keys on the target and the eight cards", () => {
    expect(contentKeys(puzzle)).toEqual({ answer: "Goal", options: ["A", "B", "C", "D", "E", "F", "G", "H"] });
  });
  it("the quality gate rejects a puzzle you can win by guessing", { timeout: 30_000 }, () => {
    // The shown cards nearly make the target, and the secret ones are tiny or huge: no measuring needed.
    const easy: Puzzle = {
      ...puzzle,
      target: { ...puzzle.target, value: 1000 },
      cards: [c("A", 500, true), c("B", 3), c("C", 470), c("D", 7, true), c("E", 2000), c("F", 3000), c("G", 5000, true), c("H", 9000)],
    };
    expect(puzzleProblem(easy)).toBeNull();
    expect(qualityProblems(easy).join(" ")).toMatch(/ignoring the totals/);
  });
});

describe("levels", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "tallywhisker").map((p) => parsePuzzle(p.puzzle)));
  const levels = levelFile.levels.map((l) => [l.name, l.puzzle] as const);

  it("has at least three levels, with stable unique ids", () => {
    expect(levelFile.game).toBe("tallywhisker");
    expect(levels.length).toBeGreaterThanOrEqual(3);
    const ids = levelFile.levels.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.slice(0, 3)).toEqual(["l1", "l2", "l3"]);
  });
  it.each(levels)("%s passes the daily puzzle validation", (_, p) => {
    expect(puzzleProblem(p)).toBeNull();
    expect(() => parsePuzzle(p)).not.toThrow();
  });
  it("shares no answer, content or even a single thing with the queue or each other", () => {
    const all = [...queued, ...levels.map(([, p]) => parsePuzzle(p))];
    const keyed = all.map((p, i) => ({ puzzleNumber: i + 1, slot: 1, game: "tallywhisker", keys: contentKeys(p) }));
    expect(findRepeats(keyed)).toEqual([]);
    const things = all.flatMap((p) => [p.target.label, ...p.cards.map((x) => x.label)].map((l) => l.toLowerCase()));
    expect(new Set(things).size).toBe(things.length);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine: [string, unknown][] = Object.entries(days).flatMap(([file, d]) =>
    d.puzzles.filter((p) => p.game === "tallywhisker").map((p): [string, unknown] => [file, p.puzzle]),
  );
  // Days are written later by the mewtex-daily skill; until then this checks the test puzzle.
  const cases: [string, unknown][] = mine.length ? mine : [["no day yet: the test puzzle", puzzle]];
  it.each(cases)("%s is a valid puzzle", (_, p) => {
    expect(puzzleProblem(p)).toBeNull();
  });
});
