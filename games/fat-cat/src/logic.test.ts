import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import {
  addGuess,
  betweenQuestions,
  bounds,
  closestIndex,
  current,
  formatNumber,
  isValidPuzzle,
  judge,
  LAST_TRY_SCORE,
  nextQuestion,
  offBy,
  parseGuess,
  type Puzzle,
  QUESTIONS,
  restoreState,
  resultOf,
  shareBody,
  solvedCount,
  type State,
  statusOf,
} from "./logic";

const q = (question: string, answer: number, unit = "", source = "A source") => ({ question, answer, unit, source });
const puzzle: Puzzle = { questions: [q("How far is the Moon?", 384_400, "km", "NASA"), q("How many keys?", 88, "keys"), q("How tall?", 828, "m")] };
/** Answers 100, 1000 and 10, so guesses are easy to read. */
const P: Puzzle = { questions: [q("A?", 100), q("B?", 1000), q("C?", 10)] };
const MAX = 14;

/** Play guesses question by question, pressing Next whenever a question is solved. */
function play(guesses: number[][], p = P, max = MAX): State {
  let state: State = { guesses: [[]] };
  for (const round of guesses) {
    if (betweenQuestions(state, p, max)) state = nextQuestion(state, p, max);
    for (const g of round) state = addGuess(state, p, max, g);
  }
  return state;
}

describe("validation", () => {
  it("accepts three different questions with positive answers", () => {
    expect(isValidPuzzle(puzzle)).toBe(true);
    expect(isValidPuzzle({ questions: [q("A?", 1), q("B?", 2), q("C?", 3, "")] })).toBe(true);
  });
  it.each([{ answer: 0 }, { answer: -3 }, { answer: "5" }, { answer: Infinity }, { question: "" }, { source: 4 }, { unit: "x".repeat(21) }])(
    "rejects a question with %j",
    (patch) => {
      expect(isValidPuzzle({ questions: [puzzle.questions[0], { ...puzzle.questions[1], ...patch }, puzzle.questions[2]] })).toBe(false);
    },
  );
  it("rejects the wrong number of questions, a repeated question and the old one-question shape", () => {
    expect(QUESTIONS).toBe(3);
    expect(isValidPuzzle({ questions: puzzle.questions.slice(0, 2) })).toBe(false);
    expect(isValidPuzzle({ questions: [...puzzle.questions, q("D?", 4)] })).toBe(false);
    expect(isValidPuzzle({ questions: [q("Same?", 1), q(" same? ", 2), q("C?", 3)] })).toBe(false);
    expect(isValidPuzzle(puzzle.questions[0])).toBe(false);
    expect(() => parsePuzzle(puzzle.questions[0])).toThrow(/3 different/);
  });
  it("keys content on all three questions", () => {
    expect(contentKeys(P)).toEqual({ answer: "A? / B? / C?", options: ["A?", "B?", "C?"] });
  });
});

describe("parseGuess", () => {
  it.each([
    ["384,400", 384_400],
    [" 384 400 ", 384_400],
    ["1.5k", 1500],
    ["3m", 3_000_000],
    ["2bn", 2e9],
    ["2.5e6", 2_500_000],
    [".5", 0.5],
  ])("%s → %d", (input, n) => {
    expect(parseGuess(input)).toBe(n);
  });
  it.each(["", "abc", "-5", "0", "1.2.3", "5x", "1e99"])("rejects %j", (input) => {
    expect(parseGuess(input)).toBeNull();
  });
});

describe("judging", () => {
  it("bands guesses by how far off they are", () => {
    expect(judge(400_000, 384_400)).toEqual({ mark: "hit", direction: "lower" });
    expect(judge(300_000, 384_400)).toEqual({ mark: "near", direction: "higher" });
    expect(judge(1_000_000, 384_400)).toEqual({ mark: "miss", direction: "lower" });
    expect(judge(384_400, 384_400)).toEqual({ mark: "hit", direction: "exact" });
  });
  it("treats exactly 5% as a hit", () => {
    expect(judge(105, 100).mark).toBe("hit");
    expect(judge(125, 100).mark).toBe("near");
    expect(judge(126, 100).mark).toBe("miss");
  });
  it("tracks the narrowing range", () => {
    expect(bounds([100_000, 1_000_000, 200_000, 500_000], 384_400)).toEqual({ above: 200_000, below: 500_000 });
  });
});

describe("review", () => {
  it("says exactly how far off each guess was", () => {
    expect(offBy(384_400, 384_400)).toBe("Spot on");
    expect(offBy(390_000, 384_400)).toBe("1.5% high");
    expect(offBy(350_000, 384_400)).toBe("9.0% low");
    expect(offBy(200_000, 384_400)).toBe("48% low");
    expect(offBy(1_000_000, 384_400)).toBe("2.6× high");
  });
  it("keeps wild guesses short", () => {
    expect(offBy(2_500, 100)).toBe("25× high");
    expect(offBy(1e15, 384_400)).toBe("100×+ high");
    expect(offBy(1, 384_400)).toBe("99% low");
  });
  it("never rounds a guess into a closer colour band", () => {
    expect(judge(105.04, 100).mark).toBe("near");
    expect(offBy(105.04, 100)).toBe("5.1% high");
    expect(offBy(105, 100)).toBe("5.0% high");
    expect(offBy(125.2, 100)).toBe("26% high");
  });
  it("finds the closest guess by relative error, earliest on ties", () => {
    expect(closestIndex([], 100)).toBe(-1);
    expect(closestIndex([200, 80, 120, 90], 100)).toBe(3);
    expect(closestIndex([110, 90], 100)).toBe(0);
  });
});

describe("three questions, one pool of tries", () => {
  it("waits on a solved question until Next, then moves on", () => {
    let state = play([[200, 100]]);
    expect(betweenQuestions(state, P, MAX)).toBe(true);
    expect(addGuess(state, P, MAX, 5)).toBe(state);
    state = nextQuestion(state, P, MAX);
    expect(current(state, P)).toMatchObject({ index: 1, guesses: [] });
    expect(nextQuestion(state, P, MAX)).toBe(state);
    expect(statusOf(state, P, MAX)).toBe("playing");
  });
  it("wins when all three are solved and shares the tries across them", () => {
    const state = play([[50, 100], [1000], [20, 12, 10]]);
    expect(solvedCount(state, P)).toBe(3);
    expect(statusOf(state, P, MAX)).toBe("won");
    expect(betweenQuestions(state, P, MAX)).toBe(false);
  });
  it("loses when the pool runs out, even mid-question", () => {
    const state = play([[100], [1, 2, 3, 4]], P, 5);
    expect(statusOf(state, P, 5)).toBe("lost");
    expect(addGuess(state, P, 5, 1000)).toBe(state);
  });
  it("never mutates the state it is given", () => {
    const state = play([[200]]);
    const copy = JSON.parse(JSON.stringify(state));
    addGuess(state, P, MAX, 100);
    expect(state).toEqual(copy);
  });
  it("shares a line per question, napping on questions never reached, with no numbers", () => {
    const state = play([[1_000_000, 300_000, 390_000], [40]], puzzle);
    expect(shareBody(state, puzzle)).toBe("🐾⬛⬇️🟧⬆️🟪🥛\n🐾⬛⬆️\n🐾💤");
    expect(shareBody(state, puzzle)).not.toMatch(/\d/);
  });
  it("formats numbers for display", () => {
    expect(formatNumber(384_400)).toBe("384,400");
    expect(formatNumber(2.345)).toBe("2.35");
    expect(formatNumber(42.195)).toBe("42.2");
    expect(formatNumber(42.195, true)).toBe("42.195");
    expect(formatNumber(1609.344, true)).toBe("1,609.344");
  });
});

describe("restore", () => {
  it("starts fresh from nothing, junk or the old one-question shape", () => {
    for (const saved of [null, {}, { guesses: "x" }, { guesses: [5, 7] }]) expect(restoreState(saved, P, MAX)).toEqual({ guesses: [[]] });
  });
  it("drops bad numbers, guesses after a solve and questions reached too early", () => {
    expect(restoreState({ guesses: [[5, "6", -1, NaN, 100, 7], [1000], [3]] }, P, MAX)).toEqual({ guesses: [[5, 100], [1000], [3]] });
    expect(restoreState({ guesses: [[5], [1000]] }, P, MAX)).toEqual({ guesses: [[5]] });
  });
  it("never keeps more than maxTries guesses", () => {
    expect(restoreState({ guesses: [[1, 2, 3, 4, 5, 6]] }, P, 4)).toEqual({ guesses: [[1, 2, 3, 4]] });
  });
  it("keeps a solved question waiting for Next", () => {
    const state = restoreState({ guesses: [[100]] }, P, MAX);
    expect(betweenQuestions(state, P, MAX)).toBe(true);
  });
});

describe("scoring (attempts model)", () => {
  it("is still playing until all three are solved or the tries run out", () => {
    expect(resultOf({ guesses: [[]] }, P, MAX)).toBeNull();
    expect(resultOf(play([[100], [1000]]), P, MAX)).toBeNull();
  });
  it("makes three first-guess solves Purrfect", () => {
    expect(resultOf(play([[104], [1000], [10]]), P, MAX)).toEqual({
      outcome: "won",
      tries: 3,
      shareBody: "🐾🟪🥛\n🐾🟪🥛\n🐾🟪🥛",
      scoreLabel: `Solved in 3/${MAX}`,
      score: 100,
      perfect: true,
    });
  });
  it("steps slower wins down evenly to 40 when the pool is spent exactly", () => {
    const scores = [4, 5, 6, 8, 11, 14].map((tries) => {
      const misses = Array<number>(tries - 3).fill(1);
      const r = resultOf(play([[...misses, 100], [1000], [10]]), P, MAX)!;
      expect(r).toMatchObject({ outcome: "won", tries, perfect: false, scoreLabel: `Solved in ${tries}/${MAX}` });
      return r.score;
    });
    expect(scores).toEqual([95, 89, 84, 73, 56, 40]);
  });
  it("counts exactly 5% off as solved and just past it as unsolved", () => {
    expect(resultOf(play([[95], [1050], [9.5]]), P, 3)?.outcome).toBe("won");
    expect(resultOf(play([[95], [1050], [9.49]]), P, 3)?.outcome).toBe("lost");
  });
  it("gives a loss partial credit for solved questions and closeness, always below the slowest win", () => {
    const nearly = resultOf(play([[100], [1000], [20, 11]]), P, 4)!;
    expect(nearly).toMatchObject({ outcome: "lost", tries: 4, perfect: false, scoreLabel: "Out of tries" });
    expect(nearly.score).toBe(34);
    expect(nearly.score).toBeLessThan(LAST_TRY_SCORE);
    expect(resultOf(play([[1e6, 1e6]]), P, 2)).toMatchObject({ score: 0, scoreLabel: "Out of tries" });
    expect(resultOf(play([[100], [2000]]), P, 2)!.score).toBe(12);
  });
  it("keeps the label short", () => {
    const r = resultOf(play([Array<number>(MAX).fill(1)]), P, MAX)!;
    expect(r.scoreLabel.length).toBeLessThanOrEqual(80);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "fat-cat").map((p) => [file, p] as const));
  it("is scheduled at least once", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => {
    expect(isValidPuzzle(day.puzzle)).toBe(true);
  });
});

describe("playtest levels", () => {
  const files = import.meta.glob<{ game: string; levels: { name: string; puzzle: unknown }[] }>("../../../content/playtest/fat-cat.json", {
    eager: true,
    import: "default",
  });
  const playtest = Object.values(files)[0]!;
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "fat-cat").map((p) => parsePuzzle(p.puzzle)));

  it("has three named levels for this game", () => {
    expect(playtest.game).toBe("fat-cat");
    expect(playtest.levels).toHaveLength(3);
    expect(new Set(playtest.levels.map((l) => l.name)).size).toBe(3);
  });
  it.each(playtest.levels.map((l) => [l.name, l.puzzle] as const))("%s passes parsePuzzle and shares no question with the queue", (_, raw) => {
    const puzzle = parsePuzzle(raw);
    const used = new Set(queued.flatMap((p) => contentKeys(p).options.map((x) => x.toLowerCase())));
    for (const question of contentKeys(puzzle).options) expect(used.has(question.toLowerCase()), question).toBe(false);
  });
  it("never asks the same question twice across the queue and the playtest levels", () => {
    const all = [...queued, ...playtest.levels.map((l) => parsePuzzle(l.puzzle))].flatMap((p) => p.questions.map((x) => x.question.toLowerCase()));
    expect(new Set(all).size).toBe(all.length);
  });
});
