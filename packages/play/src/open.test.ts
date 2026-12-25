import { describe, expect, it } from "vitest";
import { MAX_SHARE_MARKS, OPEN_MAX_TRIES, openGuess, openTries, shareMarks } from "./open";

describe("open-ended puzzles", () => {
  it("report any move count inside what the host accepts", () => {
    expect([0, 1, 40, 5000].map(openTries)).toEqual([1, 1, 40, OPEN_MAX_TRIES]);
    expect(openGuess(5000)).toBeLessThan(OPEN_MAX_TRIES);
  });

  it("the share card stays short however many moves there were", () => {
    expect(shareMarks(Array(12).fill("x"))).toBe("xxxxxxxxxx\nxx");
    expect(shareMarks(Array(MAX_SHARE_MARKS + 900).fill("x"))).toBe("xxxxxxxxxx\nxxxxxxxxxx\nxxxxxxxxxx\nand 900 more");
  });
});
