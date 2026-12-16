import { expect, it } from "vitest";
import { pairs, permutation } from "@purrhaps/play/pairs";
import { timeline } from "./logic";

it("draws eight distinct chronological milestones with a close call", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const dates = timeline(seed).entries.map((e) => Date.parse(`1 ${e.value} UTC`));
    expect(new Set(dates).size).toBe(8);
    expect(dates).toEqual([...dates].sort((a, b) => a - b));
    expect(dates[5]! - dates[4]!).toBeLessThan(240 * 86400000);
  }
});

it("preserves partial credit and rejects duplicate saved picks", () => {
  expect(pairs([0, 1, 2, 3, 4, 5, 7, 6])).toBe(27);
  expect(pairs([2, 1, 0])).toBe(0);
  expect(permutation([0, 1, 1], 3)).toBe(false);
});
