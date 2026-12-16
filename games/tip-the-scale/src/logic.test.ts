import { describe, expect, it } from "vitest";
import {
  candidates,
  isValidAnswer,
  isValidPuzzle,
  isValidWeighing,
  lastAnswer,
  markAnswer,
  moveCounts,
  restoreState,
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
    expect(shareBody(state, puzzle)).toBe("⚖️ 1 weighing\n🟪🟪🟪🟪🟪");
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
  const days = import.meta.glob<{ game: string; puzzle: unknown }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).filter(([, d]) => d.game === "tip-the-scale");
  it.each(mine)("%s is a valid puzzle", (_, day) => {
    expect(isValidPuzzle(day.puzzle)).toBe(true);
  });
});
