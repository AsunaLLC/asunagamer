import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import {
  addGuess,
  canTighten,
  insideCatch,
  lockIn,
  alreadyCrossedOut,
  averageScore,
  betweenQuestions,
  catches,
  catchPoints,
  current,
  formatNumber,
  isValidPuzzle,
  MAX_RATIO,
  nextQuestion,
  parseGuess,
  pointsFor,
  type Puzzle,
  questionScore,
  QUESTIONS,
  type Range,
  rangeProblem,
  restoreState,
  resultOf,
  shareBody,
  solvedCount,
  type State,
  statusOf,
  triesPerQuestion,
  triesUsed,
} from "./logic";

const q = (question: string, answer: number, unit = "", source = "A source") => ({ question, answer, unit, source });
const puzzle: Puzzle = { questions: [q("How far is the Moon?", 384_400, "km", "NASA"), q("How many keys?", 88, "keys"), q("How tall?", 828, "m")] };
/** Answers 100, 1000 and 10, so ranges are easy to read. */
const P: Puzzle = { questions: [q("A?", 100), q("B?", 1000), q("C?", 10)] };
const MAX = 9;

/** Play ranges question by question, pressing Next whenever a question is done. */
function play(rounds: Range[][], p = P, max = MAX): State {
  let state: State = { guesses: [[]] };
  for (const round of rounds) {
    if (betweenQuestions(state, p, max)) state = nextQuestion(state, p, max);
    for (const r of round) state = addGuess(state, p, max, r);
    // Bank a catch, as pressing Lock in does.
    state = lockIn(state, p, max);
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

describe("ranges", () => {
  it("catches an answer inside the range, ends included", () => {
    expect(catches([90, 110], 100)).toBe(true);
    expect(catches([100, 200], 100)).toBe(true);
    expect(catches([50, 100], 100)).toBe(true);
    expect(catches([101, 200], 100)).toBe(false);
  });
  it("refuses a range upside down or wider than 10 times, for free", () => {
    expect(rangeProblem(200, 100)).toBe("order");
    expect(rangeProblem(100, 1001)).toBe("wide");
    expect(rangeProblem(100, 1000)).toBeNull();
    expect(rangeProblem(88, 88)).toBeNull();
    const state = play([[[200, 100]], [[1, 11]]]);
    expect(triesUsed(state)).toBe(0);
  });
  it("is worth more the narrower it is", () => {
    expect(pointsFor([88, 88])).toBe(100);
    expect(pointsFor([100, 101])).toBe(100);
    expect(pointsFor([100, 110])).toBe(96);
    expect(pointsFor([100, 200])).toBe(70);
    expect(pointsFor([100, 300])).toBe(52);
    expect(pointsFor([100, 1000])).toBe(10);
    expect(pointsFor([100, 1000 / 1.01])).toBe(10);
    expect(MAX_RATIO).toBe(10);
  });
  it("refuses a range that sits inside one already crossed out", () => {
    expect(alreadyCrossedOut([[200, 900]], [300, 400])).toBe(true);
    expect(alreadyCrossedOut([[200, 900]], [150, 400])).toBe(false);
    const state = play([[[200, 900], [300, 400]]]);
    expect(triesUsed(state)).toBe(1);
  });
});

describe("three questions, three tries each", () => {
  it("splits the tries evenly over the questions", () => {
    expect(triesPerQuestion(9)).toBe(3);
    expect(triesPerQuestion(6)).toBe(2);
    expect(triesPerQuestion(2)).toBe(1);
  });
  it("crosses out a miss, then waits on a caught question until Next", () => {
    let state = play([[[200, 900], [60, 150]]]);
    expect(triesUsed(state)).toBe(2);
    expect(betweenQuestions(state, P, MAX)).toBe(true);
    expect(addGuess(state, P, MAX, [90, 110])).toBe(state);
    state = nextQuestion(state, P, MAX);
    expect(current(state, P)).toMatchObject({ index: 1, guesses: [] });
    expect(nextQuestion(state, P, MAX)).toBe(state);
    expect(statusOf(state, P, MAX)).toBe("playing");
  });
  it("ends a question after its own tries and moves on, so every question is reached", () => {
    let state = play([[[1, 2], [3, 4], [5, 6]]]);
    expect(betweenQuestions(state, P, MAX)).toBe(true);
    expect(addGuess(state, P, MAX, [90, 110])).toBe(state);
    state = nextQuestion(state, P, MAX);
    expect(current(state, P).index).toBe(1);
    state = play([[[1, 2], [3, 4], [5, 6]], [[1, 2], [3, 4], [5, 6]], [[1, 2], [3, 4], [5, 6]]]);
    expect(state.guesses).toHaveLength(3);
    expect(statusOf(state, P, MAX)).toBe("lost");
  });
  it("is over once the last question is done, whatever happened before", () => {
    const state = play([[[1, 2], [3, 4], [5, 6]], [[900, 1100]], [[8, 12]]]);
    expect(solvedCount(state, P)).toBe(2);
    expect(statusOf(state, P, MAX)).toBe("won");
    expect(betweenQuestions(state, P, MAX)).toBe(false);
  });
  it("never mutates the state it is given", () => {
    const state = play([[[200, 300]]]);
    const copy = JSON.parse(JSON.stringify(state));
    addGuess(state, P, MAX, [90, 110]);
    nextQuestion(addGuess(state, P, MAX, [90, 110]), P, MAX);
    expect(state).toEqual(copy);
  });
  it("shares a line per question with no numbers: misses, then a tight or loose catch", () => {
    const state = play([[[100_000, 200_000], [350_000, 400_000]], [[10, 100]], [[1, 2], [3, 4], [5, 6]]], puzzle);
    expect(shareBody(state, puzzle)).toBe("🐾⬛🟪🥛\n🐾🟧🥛\n🐾⬛⬛⬛");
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

describe("tightening a catch", () => {
  // Question 1's answer is 100.
  it("keeps the answer hidden after a catch with tries left: lock in or tighten", () => {
    const state = addGuess({ guesses: [[]] }, P, MAX, [50, 200]);
    expect(canTighten(state, P, MAX)).toBe(true);
    expect(betweenQuestions(state, P, MAX)).toBe(false);
    const locked = lockIn(state, P, MAX);
    expect(betweenQuestions(locked, P, MAX)).toBe(true);
    expect(questionScore(locked.guesses[0]!, 100)).toBe(pointsFor([50, 200]));
  });
  it("ends the question by itself when the catch is already worth full points", () => {
    const exact = addGuess({ guesses: [[]] }, P, MAX, [100, 100]);
    expect(canTighten(exact, P, MAX)).toBe(false);
    expect(betweenQuestions(exact, P, MAX)).toBe(true);
    expect(questionScore(exact.guesses[0]!, 100)).toBe(100);
  });
  it("only takes a narrower range inside the catch", () => {
    expect(insideCatch([80, 120], [50, 200])).toBe(true);
    expect(insideCatch([50, 200], [50, 200])).toBe(false);
    expect(insideCatch([40, 120], [50, 200])).toBe(false);
    const state = addGuess({ guesses: [[]] }, P, MAX, [50, 200]);
    expect(addGuess(state, P, MAX, [40, 120])).toBe(state);
    expect(addGuess(state, P, MAX, [80, 120])).not.toBe(state);
  });
  it("scores a tighter catch higher, and a missed tighten keeps the catch less 20", () => {
    let state = addGuess({ guesses: [[]] }, P, MAX, [50, 200]);
    const wide = pointsFor([50, 200]);
    const tight = addGuess(state, P, MAX, [90, 110]);
    expect(questionScore(tight.guesses[0]!, 100)).toBe(pointsFor([90, 110]));
    expect(pointsFor([90, 110])).toBeGreaterThan(wide);
    state = addGuess(state, P, MAX, [120, 190]);
    expect(questionScore(state.guesses[0]!, 100)).toBe(wide - 20);
    // The question goes on: one try left to tighten again, or lock in.
    expect(canTighten(state, P, MAX)).toBe(true);
    state = addGuess(state, P, MAX, [60, 110]);
    expect(betweenQuestions(state, P, MAX)).toBe(true);
    expect(questionScore(state.guesses[0]!, 100)).toBe(Math.max(10, pointsFor([60, 110]) - 20));
  });
});

describe("restore", () => {
  it("starts fresh from nothing, junk or older one-number shapes", () => {
    for (const saved of [null, {}, { guesses: "x" }, { guesses: [5, 7] }, { guesses: [[5, 100]] }]) {
      expect(restoreState(saved, P, MAX)).toEqual({ guesses: [[]] });
    }
  });
  it("drops bad ranges, ranges after a catch and questions reached too early", () => {
    const saved = { guesses: [[[5, 6], [6, 5], [1, 100], ["9", 10], [-1, 5], [90, 110], [200, 300]], [[900, 1100]], [[8, 12]]] };
    expect(restoreState(saved, P, MAX)).toEqual({ guesses: [[[5, 6], [90, 110]], [[900, 1100]], [[8, 12]]] });
    expect(restoreState({ guesses: [[[5, 6]], [[900, 1100]]] }, P, MAX)).toEqual({ guesses: [[[5, 6]]] });
  });
  it("keeps at most a question's own tries, and moves on after them", () => {
    const saved = { guesses: [[[1, 2], [3, 4], [5, 6], [7, 8]], [[900, 1100]]] };
    expect(restoreState(saved, P, MAX)).toEqual({ guesses: [[[1, 2], [3, 4], [5, 6]], [[900, 1100]]] });
  });
  it("keeps a locked-in question waiting for Next, and a caught one open to tighten", () => {
    expect(betweenQuestions(restoreState({ guesses: [[[90, 110]]], locked: true }, P, MAX), P, MAX)).toBe(true);
    const open = restoreState({ guesses: [[[50, 200]]] }, P, MAX);
    expect(open).toEqual({ guesses: [[[50, 200]]] });
    expect(canTighten(open, P, MAX)).toBe(true);
  });
  it("keeps tightened ranges inside the catch and drops the rest", () => {
    const saved = { guesses: [[[50, 200], [80, 120], [300, 400]]] };
    expect(restoreState(saved, P, MAX)).toEqual({ guesses: [[[50, 200], [80, 120]]] });
  });
});

describe("scoring (points model, averaged over the questions)", () => {
  it("is still playing until the last question is done", () => {
    expect(resultOf({ guesses: [[]] }, P, MAX)).toBeNull();
    expect(resultOf(play([[[90, 110]], [[900, 1100]]]), P, MAX)).toBeNull();
  });
  it("makes three exact first-try catches Purrfect", () => {
    expect(resultOf(play([[[100, 100]], [[1000, 1000]], [[10, 10]]]), P, MAX)).toEqual({
      outcome: "won",
      tries: 3,
      shareBody: "🐾🟪🥛\n🐾🟪🥛\n🐾🟪🥛",
      scoreLabel: "300/300 points",
      score: 100,
      perfect: true,
    });
  });
  it("takes 20 points off a catch for each earlier miss on that question, down to 10", () => {
    expect(catchPoints([100, 100], 0)).toBe(100);
    expect(catchPoints([100, 100], 1)).toBe(80);
    expect(catchPoints([100, 100], 2)).toBe(60);
    expect(catchPoints([100, 200], 2)).toBe(30);
    expect(catchPoints([100, 1000], 2)).toBe(10);
    expect(questionScore([[1, 2], [100, 200]], 100)).toBe(50);
    expect(questionScore([[1, 2], [3, 4], [5, 6]], 100)).toBe(0);
  });
  it("averages the three question scores", () => {
    const state = play([[[1, 2], [100, 200]], [[500, 1500]], [[1, 2], [3, 4], [5, 6]]]);
    expect(averageScore(state, P)).toBe(Math.round((50 + 52 + 0) / 3));
    expect(resultOf(state, P, MAX)).toMatchObject({ outcome: "won", tries: 6, perfect: false, scoreLabel: "102/300 points", score: 34 });
  });
  it("clears with two catches, however loose", () => {
    const low = resultOf(play([[[50, 500]], [[1, 2], [3, 4], [5, 6]], [[1, 10]]]), P, MAX)!;
    expect(low).toMatchObject({ outcome: "won", perfect: false, scoreLabel: "20/300 points", score: 7 });
    const loose = resultOf(play([[[50, 500]], [[500, 5000]], [[1, 10]]]), P, MAX)!;
    expect(loose).toMatchObject({ outcome: "won", scoreLabel: "30/300 points", score: 10 });
  });
  it("is Knocked off with one catch, however tight, with the same result line", () => {
    const one = resultOf(play([[[100, 100]], [[1, 2], [3, 4], [5, 6]], [[1, 2], [3, 4], [5, 6]]]), P, MAX)!;
    expect(one).toMatchObject({ outcome: "lost", perfect: false, scoreLabel: "100/300 points", score: 0 });
  });
  it("keeps the label short", () => {
    expect(resultOf(play([[[100, 100]], [[1000, 1000]], [[10, 10]]]), P, MAX)!.scoreLabel.length).toBeLessThanOrEqual(80);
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

describe("levels", () => {
  const files = import.meta.glob<{ game: string; levels: { name: string; puzzle: unknown }[] }>("../../../content/levels/fat-cat.json", {
    eager: true,
    import: "default",
  });
  const library = Object.values(files)[0]!;
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "fat-cat").map((p) => parsePuzzle(p.puzzle)));

  it("has three named levels for this game, easiest first with stable ids", () => {
    expect(library.game).toBe("fat-cat");
    expect(library.levels).toHaveLength(3);
    expect(library.levels.map((l) => (l as { id?: string }).id)).toEqual(["l1", "l2", "l3"]);
    expect(new Set(library.levels.map((l) => l.name)).size).toBe(3);
  });
  it.each(library.levels.map((l) => [l.name, l.puzzle] as const))("%s passes parsePuzzle and shares no question with the queue", (_, raw) => {
    const puzzle = parsePuzzle(raw);
    const used = new Set(queued.flatMap((p) => contentKeys(p).options.map((x) => x.toLowerCase())));
    for (const question of contentKeys(puzzle).options) expect(used.has(question.toLowerCase()), question).toBe(false);
  });
  it("never asks the same question twice across the queue and the levels", () => {
    const all = [...queued, ...library.levels.map((l) => parsePuzzle(l.puzzle))].flatMap((p) => p.questions.map((x) => x.question.toLowerCase()));
    expect(new Set(all).size).toBe(all.length);
  });
});
