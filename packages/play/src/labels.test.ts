import { isResultLine } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { countLabel, OUT_OF_PAWS, OUT_OF_TRIES, outOfPlaceLabel, parLabel, percentLabel, scoreOnlyLabel, triesLabel } from "./labels";
import { OUT_OF_PLACE_PASS, outOfPlace, outOfPlaceScore } from "./pairs";

describe("result lines", () => {
  it("use the standard formats, one number each", () => {
    expect(triesLabel(3, 6)).toBe("Solved in 3/6");
    expect(parLabel(5, ["scan", "scans"], 4)).toBe("5 scans (Purrfect in 4)");
    expect(parLabel(1, ["stroke", "strokes"], 3)).toBe("1 stroke (Purrfect in 3)");
    expect(countLabel(9, 12, "paw prints")).toBe("9/12 paw prints");
    expect(percentLabel(87.25, "accuracy", 1)).toBe("87.3% accuracy");
    expect(percentLabel(82, "deep")).toBe("82% deep");
    expect(scoreOnlyLabel(80)).toBe("Score 80");
    expect(scoreOnlyLabel(100)).toBe("Score 100");
    expect(scoreOnlyLabel(0)).toBe("Score 0");
    expect(scoreOnlyLabel(84.6)).toBe("Score 85");
    expect(outOfPlaceLabel(0)).toBe("In perfect order");
    expect(outOfPlaceLabel(2)).toBe("2 out of place");
    expect(OUT_OF_TRIES).toBe("Out of tries");
    expect(OUT_OF_PAWS).toBe("Out of tries");
  });
});

describe("outOfPlace", () => {
  it("counts the fewest items to move, so one misplaced item is one even when it shifts the rest", () => {
    expect(outOfPlace([0, 1, 2, 3, 4, 5, 6, 7])).toBe(0);
    expect(outOfPlace([7, 0, 1, 2, 3, 4, 5, 6])).toBe(1);
    expect(outOfPlace([1, 0, 2, 3, 4, 5, 6, 7])).toBe(1);
    expect(outOfPlace([7, 1, 2, 3, 4, 5, 6, 0])).toBe(2);
    expect(outOfPlace([7, 6, 5, 4, 3, 2, 1, 0])).toBe(7);
  });
});

describe("outOfPlaceScore", () => {
  it("is Purrfect at 0, Great at 1-2, Good at the pass line and Knocked off beyond it", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(outOfPlaceScore)).toEqual([100, 80, 40, 0, 0, 0, 0, 0]);
    expect(OUT_OF_PLACE_PASS).toBe(2);
  });
});

describe("the host", () => {
  // The host shows an unrecognised line as its score ("Score 96"), so every helper's line must be one it knows.
  it("recognises every line these helpers write", () => {
    const lines = [
      triesLabel(1, 1),
      triesLabel(3, 6),
      parLabel(1, ["stroke", "strokes"], 3),
      parLabel(12, ["link", "links"], 4),
      countLabel(0, 6, "misfits"),
      countLabel(280, 300, "points"),
      countLabel(9, 12, "paw prints"),
      percentLabel(87.25, "accuracy", 1),
      percentLabel(100, "on the beat"),
      scoreOnlyLabel(0),
      scoreOnlyLabel(100),
      outOfPlaceLabel(0),
      outOfPlaceLabel(3),
      OUT_OF_TRIES,
    ];
    for (const line of lines) expect(isResultLine(line), line).toBe(true);
  });
});
