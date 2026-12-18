import { describe, expect, it } from "vitest";
import {
  type Action,
  candidates,
  isValidAnswer,
  isValidPuzzle,
  isValidWeighing,
  lastAnswer,
  markAnswer,
  PAR,
  progress,
  restoreState,
  resultOf,
  triesFor,
  scoreFor,
  shareBody,
  type State,
  statusOf,
  weigh,
} from "./logic";

const puzzle = { weights: [4, 1, 5, 2, 3] };
const RIGHT: Action = { kind: "answer", weights: [4, 1, 5, 2, 3] };
const WRONG_WEIGHTS = [3, 1, 5, 2, 4];
const WRONG: Action = { kind: "answer", weights: WRONG_WEIGHTS };
const WEIGH: Action = { kind: "weigh", left: [0], right: [1] };

describe("puzzle validation", () => {
  it("accepts the weights 1 to 5, one per shape", () => {
    expect(isValidPuzzle(puzzle)).toBe(true);
  });
  it.each([[[1, 2, 3, 4]], [[1, 1, 2, 3, 4]], [[0, 1, 2, 3, 4]], [[1, 2, 3, 4, 6]], [[1, 2, 3, 4, 2.5]], ["nope"]])(
    "rejects %j",
    (weights) => {
      expect(isValidPuzzle({ weights })).toBe(false);
    },
  );
});

describe("level knobs", () => {
  const clue = { left: [0], right: [1] };
  it("accepts up to two valid free clues and a whole number of tries", () => {
    expect(isValidPuzzle({ ...puzzle, clues: [clue], tries: 5 })).toBe(true);
    expect(isValidPuzzle({ ...puzzle, clues: [clue, clue, clue] })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, clues: [] })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, clues: [{ left: [0], right: [0] }] })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, tries: 4.5 })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, tries: 0 })).toBe(false);
  });
  it("never gives more tries than the game allows", () => {
    expect(triesFor({ ...puzzle, tries: 5 }, 7)).toBe(5);
    expect(triesFor({ ...puzzle, tries: 9 }, 7)).toBe(7);
    expect(triesFor(puzzle, 7)).toBe(7);
  });
  it("counts clues as already seen, for free", () => {
    const withClue = { ...puzzle, clues: [clue] };
    expect(candidates({ actions: [] }, withClue)).toHaveLength(60);
    expect(progress({ actions: [WEIGH] }, withClue, 7)).toMatchObject({ used: 1, weighings: 1 });
  });
  it("ends a fewer-tries level sooner, and any win there is Purrfect", () => {
    const short = { ...puzzle, tries: 5 };
    expect(statusOf({ actions: Array(5).fill(WEIGH) }, short, 7)).toBe("lost");
    expect(resultOf({ actions: [...Array<Action>(4).fill(WEIGH), RIGHT] }, short, 7)).toMatchObject({ outcome: "won", tries: 5, score: 100 });
  });
});

describe("weighing", () => {
  it("drops the heavier pan", () => {
    expect(weigh(puzzle.weights, [0], [1])).toBe("left");
    expect(weigh(puzzle.weights, [1], [2])).toBe("right");
    expect(weigh(puzzle.weights, [1, 3], [4])).toBe("level");
  });
  it("needs a shape on each pan and none on both", () => {
    expect(isValidWeighing([0], [1])).toBe(true);
    expect(isValidWeighing([], [1])).toBe(false);
    expect(isValidWeighing([0, 1], [1])).toBe(false);
    expect(isValidWeighing([0, 0], [1])).toBe(false);
    expect(isValidWeighing([5], [1])).toBe(false);
  });
});

describe("answers", () => {
  it("marks each shape right or wrong for the review", () => {
    expect(markAnswer(WRONG_WEIGHTS, puzzle.weights)).toEqual(["miss", "hit", "hit", "hit", "miss"]);
  });
  it("use every weight once", () => {
    expect(isValidAnswer([1, 2, 3, 4, 5])).toBe(true);
    expect(isValidAnswer([1, 2, 3, 4, 4])).toBe(false);
    expect(isValidAnswer([2, 3, 4, 5, 6])).toBe(false);
  });
  it("only tell the player right or wrong, so they can't stand in for weighing", () => {
    // Two wrong answers with different numbers of right shapes leave the same possibilities.
    const oneRight = candidates({ actions: [{ kind: "answer", weights: [4, 2, 1, 3, 5] }] }, puzzle);
    const noneRight = candidates({ actions: [{ kind: "answer", weights: [5, 2, 1, 3, 4] }] }, puzzle);
    expect(oneRight).toHaveLength(119);
    expect(noneRight).toHaveLength(119);
  });
});

describe("tries", () => {
  it("costs one per weighing and right answer, three per wrong answer", () => {
    expect(progress({ actions: [WEIGH, WEIGH, RIGHT] }, puzzle, 10)).toMatchObject({ status: "won", used: 3, weighings: 2, wrongAnswers: 0 });
    expect(progress({ actions: [WEIGH, WRONG, WEIGH] }, puzzle, 10)).toMatchObject({ status: "playing", used: 5, wrongAnswers: 1 });
  });
  it("loses when the tries run out, even part-way through a wrong answer", () => {
    expect(statusOf({ actions: Array(10).fill(WEIGH) }, puzzle, 10)).toBe("lost");
    expect(progress({ actions: [...Array(8).fill(WEIGH), WRONG] }, puzzle, 10)).toMatchObject({ status: "lost", used: 10 });
    expect(statusOf({ actions: [...Array(9).fill(WEIGH), RIGHT] }, puzzle, 10)).toBe("won");
  });
  it("ignores anything after the game ended", () => {
    expect(progress({ actions: [RIGHT, WRONG, WEIGH] }, puzzle, 10)).toMatchObject({ status: "won", used: 1, played: 1 });
  });
});

describe("share", () => {
  it("shows one symbol per try used and never the weights", () => {
    const state: State = { actions: [WEIGH, WEIGH, WRONG, WEIGH, RIGHT] };
    const body = shareBody(state, puzzle);
    expect(body).toBe("⚖️⚖️\n⬛⬛⬛\n⚖️\n🟪🐾");
    expect(body).not.toMatch(/[0-9]/);
    expect(shareBody({ actions: [WEIGH, WRONG] }, puzzle)).toBe("⚖️\n⬛⬛⬛😿");
  });
});

describe("scoring", () => {
  const solve = (weighings: number, wrongAnswers = 0): State => ({
    actions: [...Array<Action>(weighings).fill(WEIGH), ...Array<Action>(wrongAnswers).fill(WRONG), RIGHT],
  });

  it("is Purrfect within par, then steps down evenly to 40 on the last try", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((t) => scoreFor(t, 10))).toEqual([100, 100, 100, 100, 100, 100, 85, 70, 55, 40]);
    expect(scoreFor(PAR + 1, PAR)).toBe(100);
  });

  it("reports a Purrfect win at par", () => {
    expect(resultOf(solve(5), puzzle, 10)).toEqual({
      outcome: "won",
      tries: 6,
      shareBody: "⚖️⚖️⚖️⚖️⚖️\n🟪🐾",
      scoreLabel: "6 tries · par 6",
      score: 100,
      perfect: true,
    });
  });

  it("counts a wrong answer as three tries", () => {
    expect(resultOf(solve(4, 1), puzzle, 10)).toMatchObject({ outcome: "won", tries: 8, scoreLabel: "8 tries · par 6", score: 70, perfect: false });
    expect(resultOf(solve(9), puzzle, 10)).toMatchObject({ tries: 10, score: 40, perfect: false });
  });

  it("reports a loss as out of tries, and nothing while playing", () => {
    expect(resultOf({ actions: [...Array<Action>(7).fill(WEIGH), WRONG] }, puzzle, 10)).toMatchObject({
      outcome: "lost",
      tries: 10,
      scoreLabel: "Out of tries",
      score: 0,
      perfect: false,
    });
    expect(resultOf({ actions: [WEIGH, WRONG] }, puzzle, 10)).toBeNull();
  });
});

describe("results review", () => {
  it("picks the most recent answer, even after later weighings", () => {
    expect(lastAnswer({ actions: [RIGHT, WEIGH, WRONG, WEIGH] })).toEqual(WRONG_WEIGHTS);
    expect(lastAnswer({ actions: [WEIGH] })).toBeNull();
  });
});

describe("candidates", () => {
  it("starts with every assignment and narrows with each weighing", () => {
    expect(candidates({ actions: [] }, puzzle)).toHaveLength(120);
    const after = candidates({ actions: [WEIGH] }, puzzle);
    expect(after).toHaveLength(60);
    expect(after).toContainEqual(puzzle.weights);
  });
});

describe("restoreState", () => {
  it("drops malformed actions and caps at maxTries", () => {
    const saved = {
      actions: [
        { kind: "weigh", left: [0], right: [0] },
        { kind: "weigh", left: [0], right: [1] },
        { kind: "answer", weights: [1, 2] },
        { kind: "answer", weights: [1, 2, 3, 4, 6] },
        { kind: "answer", weights: [1, 2, 3, 4, 5] },
        null,
      ],
    };
    expect(restoreState(saved, 10).actions).toHaveLength(2);
    expect(restoreState(saved, 1).actions).toHaveLength(1);
    expect(restoreState(null, 10).actions).toEqual([]);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "tip-the-scale").map((p) => [file, p] as const));
  it("is scheduled at least once", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => {
    expect(isValidPuzzle(day.puzzle)).toBe(true);
  });
});
