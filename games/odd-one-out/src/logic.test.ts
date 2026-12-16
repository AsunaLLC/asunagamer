import { expect, it } from "vitest";
import { marks, rounds } from "./logic";

it("scores a partial round independently of shuffled positions and rejects foreign choices", () => {
  const games = rounds(6);
  expect(games.every((g) => new Set(g.choices).size === 4 && g.choices.includes(g.odd))).toBe(true);
  expect(marks(6, ["Fennec", "June", "Bergen"])).toEqual([true, false, true]);
  expect(() => marks(6, ["August"])).toThrow();
});
