import { expect, it } from "vitest";
import { first, goal, options, restore } from "./logic";

it("has a three-link minimum and also accepts a longer cast chain", () => {
  expect(options([])).not.toContain(goal);
  for (const movie of options([])) expect(options([movie])).not.toContain(goal);
  expect(options(restore(["Catch Me If You Can", "The Wolf of Wall Street"]))).toContain(goal);
  expect(options(restore(["Cast Away", "What Women Want", "Crazy, Stupid, Love"]))).toContain(goal);
});

it("rejects jumps and cycles and stops on arrival", () => {
  expect(() => restore([goal])).toThrow();
  expect(() => restore(["Cast Away", first])).toThrow();
  expect(options(restore(["Catch Me If You Can", "The Wolf of Wall Street", goal]))).toEqual([]);
});
