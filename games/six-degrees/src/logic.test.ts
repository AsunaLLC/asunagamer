import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import { limit, options as optionsOf, restore as restoreOf, scoreOf as scoreOfP, shareBody as shareBodyOf, shortest as shortestOf, status as statusOf, trail as trailOf } from "./logic";

// Featured credits only, not exhaustive cast lists. Every pairing below is a real credit.
const P = parsePuzzle({
  start: "Toy Story",
  goal: "Barbie",
  cast: {
    "Toy Story": ["Tom Hanks", "Tim Allen"],
    "Catch Me If You Can": ["Tom Hanks", "Leonardo DiCaprio"],
    "The Wolf of Wall Street": ["Leonardo DiCaprio", "Margot Robbie"],
    "Cast Away": ["Tom Hanks", "Helen Hunt"],
    "What Women Want": ["Helen Hunt", "Marisa Tomei"],
    "Crazy, Stupid, Love": ["Marisa Tomei", "Ryan Gosling", "Emma Stone"],
    "Galaxy Quest": ["Tim Allen", "Sigourney Weaver"],
    "Avatar": ["Sigourney Weaver", "Zoe Saldaña"],
    "Titanic": ["Kate Winslet", "Leonardo DiCaprio"],
    "Avatar: The Way of Water": ["Kate Winslet", "Zoe Saldaña", "Sigourney Weaver"],
    "La La Land": ["Emma Stone", "Ryan Gosling"],
    "Barbie": ["Margot Robbie", "Ryan Gosling"],
  },
});
const first = P.start;
const goal = P.goal;
const options = (path: string[]) => optionsOf(P, path);
const restore = (v: unknown) => restoreOf(P, v);
const scoreOf = (path: string[]) => scoreOfP(P, path);
const shareBody = (path: string[]) => shareBodyOf(P, path);
const shortest = () => shortestOf(P);
const status = (path: string[]) => statusOf(P, path);
const trail = (path: string[]) => trailOf(P, path);

it("validates the cast list and keeps the shortest trail between 3 and 4 links", () => {
  expect(() => parsePuzzle({ ...P, goal: "Nope" })).toThrow(/start and goal/);
  expect(() => parsePuzzle({ ...P, goal: "Catch Me If You Can" })).toThrow(/3–4 links/);
  const { Barbie: _, ...noBarbie } = P.cast;
  expect(() => parsePuzzle({ ...P, goal: "La La Land", cast: { ...noBarbie, "La La Land": ["Nobody"] } })).toThrow(/unreachable/);
  expect(() => parsePuzzle({ seed: 8 })).toThrow();
  expect(contentKeys(P)).toMatchObject({ answer: "Toy Story -> Barbie" });
});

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
