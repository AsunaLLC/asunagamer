import { describe, expect, it } from "vitest";
import {
  type Action,
  candidates,
  isValidAnswer,
  isValidPuzzle,
  isValidWeighing,
  lastAnswer,
  markAnswer,
  moveCounts,
  PAR,
  restoreState,
  resultOf,
  scoreFor,
  shareBody,
  spareWeight,
  type State,
  statusOf,
  weigh,
} from "./logic";

const puzzle = { weights: [4, 1, 6, 2, 5] };

describe("puzzle validation", () => {
  it("accepts five distinct weights from 1 to 6", () => {
    expect(isValidPuzzle(puzzle)).toBe(true);
  });
  it.each([[[1, 2, 3, 4]], [[1, 1, 2, 3, 4]], [[0, 1, 2, 3, 4]], [[1, 2, 3, 4, 7]], [[1, 2, 3, 4, 2.5]], ["nope"]])(
    "rejects %j",
    (weights) => {
      expect(isValidPuzzle({ weights })).toBe(false);
    },
  );
});

describe("weighing", () => {
  it("drops the heavier pan", () => {
    expect(weigh(puzzle.weights, [0], [1])).toBe("left");
    expect(weigh(puzzle.weights, [1], [2])).toBe("right");
    expect(weigh(puzzle.weights, [0, 3], [2])).toBe("level");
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
  it("marks exact, off-by-one and further-off weights", () => {
    expect(markAnswer([4, 2, 3, 2, 6], puzzle.weights)).toEqual(["hit", "near", "miss", "hit", "near"]);
  });
  it("requires distinct weights", () => {
    expect(isValidAnswer([1, 2, 3, 4, 5])).toBe(true);
    expect(isValidAnswer([1, 2, 3, 4, 4])).toBe(false);
  });
});

describe("status and share", () => {
  it("wins on a correct answer, loses when lives run out", () => {
    const state: State = {
      actions: [
        { kind: "weigh", left: [0], right: [1] },
        { kind: "answer", weights: [4, 1, 6, 2, 5] },
      ],
    };
    expect(statusOf(state, puzzle, 10)).toBe("won");
    expect(statusOf({ actions: state.actions.slice(0, 1) }, puzzle, 1)).toBe("lost");
    expect(statusOf({ actions: state.actions.slice(0, 1) }, puzzle, 10)).toBe("playing");
    expect(shareBody(state, puzzle)).toBe("⚖️\n🟪🟪🟪🟪🟪🐾");
  });
  it("shares runs of weighings and marked answers in order, without the weights", () => {
    const state: State = {
      actions: [
        { kind: "weigh", left: [0], right: [1] },
        { kind: "weigh", left: [2], right: [3] },
        { kind: "answer", weights: [3, 1, 6, 2, 5] },
        { kind: "weigh", left: [0], right: [4] },
      ],
    };
    const body = shareBody(state, puzzle);
    expect(body).toBe("⚖️⚖️\n🟧🟪🟪🟪🟪\n⚖️😿");
    expect(body).not.toMatch(/[0-9]/);
  });
});

describe("scoring", () => {
  const solve = (weighings: number, wrongAnswers = 0): State => ({
    actions: [
      ...Array.from({ length: weighings }, (): Action => ({ kind: "weigh", left: [0], right: [1] })),
      ...Array.from({ length: wrongAnswers }, (): Action => ({ kind: "answer", weights: [3, 1, 6, 2, 5] })),
      { kind: "answer", weights: [4, 1, 6, 2, 5] },
    ],
  });

  it("is Purrfect within par, then steps down evenly to 40 on the last life", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((t) => scoreFor(t, 10))).toEqual([100, 100, 100, 100, 90, 80, 70, 60, 50, 40]);
    expect(scoreFor(PAR + 1, PAR)).toBe(100);
  });

  it("reports a Purrfect win at par", () => {
    expect(resultOf(solve(2, 1), puzzle, 10)).toEqual({
      outcome: "won",
      tries: 4,
      shareBody: "⚖️⚖️\n🟧🟪🟪🟪🟪\n🟪🟪🟪🟪🟪🐾",
      scoreLabel: "4/10 paws · 2 weighings · Purrfect!",
      score: 100,
      perfect: true,
    });
  });

  it("reports a slower win without the Purrfect badge", () => {
    expect(resultOf(solve(1, 4), puzzle, 10)).toMatchObject({
      outcome: "won",
      tries: 6,
      scoreLabel: "6/10 paws · 1 weighing",
      score: 80,
      perfect: false,
    });
    expect(resultOf(solve(9), puzzle, 10)).toMatchObject({ tries: 10, score: 40, perfect: false });
  });

  it("reports a loss with the best guess, and nothing while playing", () => {
    const lost: State = { actions: [...solve(8, 2).actions.slice(0, 9), { kind: "answer", weights: [5, 1, 6, 2, 4] }] };
    expect(resultOf(lost, puzzle, 10)).toMatchObject({
      outcome: "lost",
      tries: 10,
      scoreLabel: "X/10 paws · best guess 4/5",
      score: 0,
      perfect: false,
    });
    expect(resultOf({ actions: solve(10).actions.slice(0, 10) }, puzzle, 10)?.scoreLabel).toBe("X/10 paws");
    expect(resultOf(solve(2), puzzle, 10)?.outcome).toBe("won");
    expect(resultOf({ actions: solve(2).actions.slice(0, 2) }, puzzle, 10)).toBeNull();
  });

  it("keeps every label short and single-line", () => {
    for (const s of [solve(0), solve(9), solve(3, 6)]) {
      const label = resultOf(s, puzzle, 10)?.scoreLabel ?? "";
      expect(label.length).toBeLessThanOrEqual(80);
      expect(label).not.toMatch(/[\r\n]/);
    }
  });
});

describe("results review", () => {
  const state: State = {
    actions: [
      { kind: "answer", weights: [3, 1, 6, 2, 5] },
      { kind: "weigh", left: [0], right: [1] },
      { kind: "answer", weights: [4, 2, 6, 1, 5] },
      { kind: "weigh", left: [2], right: [3, 4] },
    ],
  };
  it("finds the spare weight", () => {
    expect(spareWeight(puzzle.weights)).toBe(3);
    expect(spareWeight([1, 2, 3, 4, 5])).toBe(6);
  });
  it("counts weighings and answers", () => {
    expect(moveCounts(state)).toEqual({ weighings: 2, answers: 2 });
    expect(moveCounts({ actions: [] })).toEqual({ weighings: 0, answers: 0 });
  });
  it("picks the most recent answer, even after later weighings", () => {
    expect(lastAnswer(state)).toEqual([4, 2, 6, 1, 5]);
    expect(lastAnswer({ actions: state.actions.filter((a) => a.kind === "weigh") })).toBeNull();
  });
});

describe("candidates", () => {
  it("starts with every assignment and narrows with each weighing", () => {
    expect(candidates({ actions: [] }, puzzle)).toHaveLength(720);
    const after = candidates({ actions: [{ kind: "weigh", left: [0], right: [1] }] }, puzzle);
    expect(after).toHaveLength(360);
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
