import { describe, expect, it } from "vitest";
import { first, goal, limit, options, restore, scoreOf, shareBody, shortest, status, trail } from "./logic";

const SHORTEST = ["Catch Me If You Can", "The Wolf of Wall Street", goal];

it("has a three-link minimum and also accepts a longer cast chain", () => {
  expect(options([])).not.toContain(goal);
  for (const movie of options([])) expect(options([movie])).not.toContain(goal);
  expect(options(restore(["Catch Me If You Can", "The Wolf of Wall Street"]))).toContain(goal);
  expect(options(restore(["Cast Away", "What Women Want", "Crazy, Stupid, Love"]))).toContain(goal);
});

it("rejects jumps and cycles and stops on arrival", () => {
  expect(() => restore([goal])).toThrow();
  expect(() => restore(["Cast Away", first])).toThrow();
  expect(options(restore(SHORTEST))).toEqual([]);
});

it("finds the shortest chain and names the actor behind every link", () => {
  expect(shortest()).toEqual(SHORTEST);
  expect(trail(shortest())).toEqual([
    { actor: "Tom Hanks", movie: "Catch Me If You Can" },
    { actor: "Leonardo DiCaprio", movie: "The Wolf of Wall Street" },
    { actor: "Margot Robbie", movie: goal },
  ]);
});

describe("scoring", () => {
  const detour1 = ["Cast Away", "What Women Want", "Crazy, Stupid, Love", goal];
  const detour2 = ["Cast Away", "What Women Want", "Crazy, Stupid, Love", "La La Land", goal];
  const detour3 = ["Galaxy Quest", "Avatar", "Avatar: The Way of Water", "Titanic", "The Wolf of Wall Street", goal];
  const deadEnd = ["Catch Me If You Can", "Titanic", "Avatar: The Way of Water", "Avatar", "Galaxy Quest"];

  it("is Purrfect only on the shortest trail and drops 15 per detour", () => {
    expect(scoreOf(SHORTEST)).toMatchObject({ score: 100, perfect: true, scoreLabel: "3 links · shortest trail!" });
    expect(scoreOf(restore(detour1))).toMatchObject({ score: 85, perfect: false, scoreLabel: "4 links · 1 detour" });
    expect(scoreOf(restore(detour2))).toMatchObject({ score: 70, scoreLabel: "5 links · 2 detours" });
    expect(scoreOf(restore(detour3))).toMatchObject({ links: limit, score: 55, scoreLabel: "6 links · 3 detours" });
  });

  it("scores a dead end as a loss", () => {
    const path = restore(deadEnd);
    expect(status(path)).toBe("lost");
    expect(scoreOf(path)).toMatchObject({ score: 0, perfect: false, scoreLabel: "Lost the scent" });
    expect(status(restore(["Cast Away"]))).toBe("playing");
  });

  it("shares paw prints without naming any movie or actor", () => {
    expect(shareBody(SHORTEST)).toBe("🎬🐾🎞️🐾🎞️🐾🏁\nPurrfect: not a single detour.");
    expect(shareBody(restore(detour1))).toContain("1 detour.");
    expect(shareBody(restore(deadEnd))).toBe("🎬🐾🎞️🐾🎞️🐾🎞️🐾🎞️🐾🎞️🙀\nLost the scent before the credits.");
    for (const path of [SHORTEST, detour3, deadEnd]) {
      for (const { actor, movie } of trail(restore(path))) {
        expect(shareBody(path)).not.toContain(actor);
        expect(shareBody(path)).not.toContain(movie);
      }
    }
  });
});
