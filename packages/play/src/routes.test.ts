import { describe, expect, it } from "vitest";
import { movesLeftTable, routeLengths } from "./routes";

/** A small graph: edges by name, solved at "G". */
function graph(edges: Record<string, string[]>) {
  const base = { start: "S", key: (p: string) => p, next: (p: string) => edges[p] ?? [], solved: (p: string) => p === "G" };
  return { ...base, movesLeft: movesLeftTable(base) };
}

describe("routeLengths", () => {
  it("lists the lengths real routes have, shortest first", () => {
    // S-G directly, S-A-G, and S-A-B-G.
    expect(routeLengths(graph({ S: ["G", "A"], A: ["G", "B", "S"], B: ["G", "A"] }), 10)).toEqual([1, 2, 3]);
  });

  it("never pads a route by going back and forth", () => {
    // Only S-A-G: S-A-S-A-G would be 4 moves, but it comes back to S.
    expect(routeLengths(graph({ S: ["A"], A: ["S", "G"] }), 10)).toEqual([2]);
  });

  it("skips lengths no route has", () => {
    // A square: S-A-G and S-B-C-D-G (2 and 4), no route of 3.
    expect(routeLengths(graph({ S: ["A", "B"], A: ["G"], B: ["C"], C: ["D"], D: ["G"] }), 10)).toEqual([2, 4]);
  });

  it("stops at `max` and at `count`", () => {
    const g = graph({ S: ["G", "A"], A: ["G", "B"], B: ["G", "C"], C: ["G"] });
    expect(routeLengths(g, 2)).toEqual([1, 2]);
    expect(routeLengths(g, 10, 2)).toEqual([1, 2]);
  });

  it("ends a route at the first solved position", () => {
    // S-G-X-G isn't a route: it was solved at G.
    expect(routeLengths(graph({ S: ["G"], G: ["X"], X: ["G"] }), 10)).toEqual([1]);
  });
});
