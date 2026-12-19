import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import {
  apply,
  canUndo,
  distance,
  fresh,
  limit,
  type Move,
  options,
  type Play,
  restore,
  scoreOf,
  shareBody,
  shortest,
  status,
  steps,
  undone,
} from "./logic";

// Featured credits only, not exhaustive cast lists. Every pairing below is a real credit.
const P = parsePuzzle({
  start: "Toy Story",
  goal: "Barbie",
  cast: {
    "Toy Story": ["Tom Hanks", "Tim Allen", "Don Rickles", "Annie Potts"],
    "Galaxy Quest": ["Tim Allen", "Sigourney Weaver", "Alan Rickman", "Sam Rockwell"],
    "Love Actually": ["Hugh Grant", "Emma Thompson", "Alan Rickman", "Bill Nighy"],
    "About Time": ["Domhnall Gleeson", "Rachel McAdams", "Bill Nighy", "Margot Robbie"],
    Barbie: ["Margot Robbie", "Ryan Gosling"],
    "Catch Me If You Can": ["Leonardo DiCaprio", "Tom Hanks", "Christopher Walken", "Amy Adams"],
    "The Green Mile": ["Tom Hanks", "Michael Clarke Duncan", "Sam Rockwell", "David Morse"],
    Ghostbusters: ["Bill Murray", "Dan Aykroyd", "Sigourney Weaver", "Annie Potts"],
    "Die Hard": ["Bruce Willis", "Alan Rickman", "Bonnie Bedelia"],
    "Sense and Sensibility": ["Emma Thompson", "Kate Winslet", "Hugh Grant", "Alan Rickman"],
    Titanic: ["Leonardo DiCaprio", "Kate Winslet", "Billy Zane", "Kathy Bates"],
    "Notting Hill": ["Julia Roberts", "Hugh Grant", "Rhys Ifans"],
    "Mean Girls": ["Lindsay Lohan", "Rachel McAdams", "Tina Fey", "Amanda Seyfried"],
    "Ex Machina": ["Domhnall Gleeson", "Alicia Vikander", "Oscar Isaac"],
  },
});
const SHORTEST = ["Galaxy Quest", "Love Actually", "About Time", "Barbie"];
const playOf = (moves: Move[]): Play => moves.reduce((play, m) => apply(P, play, m), fresh());

it("validates the cast list and requires a four-link shortest trail", () => {
  expect(() => parsePuzzle({ ...P, goal: "Nope" })).toThrow(/start and goal/);
  expect(() => parsePuzzle({ ...P, goal: "Love Actually" })).toThrow(/4 links \(it is 2\)/);
  const { Barbie: _, ...noBarbie } = P.cast;
  expect(() => parsePuzzle({ ...P, goal: "Notting Hill", cast: { ...noBarbie, "Notting Hill": ["Nobody"] } })).toThrow(/unreachable/);
  expect(() => parsePuzzle({ seed: 8 })).toThrow();
  expect(contentKeys(P)).toMatchObject({ answer: "Toy Story -> Barbie" });
});

it("finds the only shortest trail and names the actor behind every link", () => {
  expect(shortest(P)).toEqual(SHORTEST);
  expect(steps(P, SHORTEST).map((s) => s.actor)).toEqual(["Tim Allen", "Alan Rickman", "Bill Nighy", "Margot Robbie"]);
  expect(options(P, [])).toEqual(["Galaxy Quest", "Catch Me If You Can", "The Green Mile", "Ghostbusters"]);
});

describe("recovering from a wrong turn", () => {
  it("shows how far the goal is after every pick", () => {
    expect(distance(P, [])).toBe(4);
    expect(distance(P, ["Galaxy Quest"])).toBe(3);
    expect(distance(P, ["Catch Me If You Can"])).toBe(5);
    expect(distance(P, ["Ghostbusters"])).toBe(4);
    expect(distance(P, ["Galaxy Quest", "Love Actually", "About Time", "Mean Girls"])).toBeNull();
  });

  it("undoes the last link for free, but the undone pick still counts", () => {
    const wrong = playOf(["Catch Me If You Can"]);
    expect(canUndo(P, fresh())).toBe(false);
    expect(canUndo(P, wrong)).toBe(true);
    const back = apply(P, wrong, null);
    expect(back).toMatchObject({ trail: [], picks: 1 });
    expect(undone(playOf(["Catch Me If You Can", null, "Galaxy Quest"]))).toEqual(["Catch Me If You Can"]);
    expect(() => apply(P, fresh(), null)).toThrow(/undo/);
    expect(() => apply(P, fresh(), "Barbie")).toThrow(/Invalid/);
  });

  it("keeps a dead end playable until the picks run out", () => {
    const dead = playOf(["Galaxy Quest", "Love Actually", "About Time", "Mean Girls"]);
    expect(options(P, dead.trail)).toEqual([]);
    expect(status(P, dead)).toBe("playing");
    const out = playOf(["Galaxy Quest", "Love Actually", "About Time", "Mean Girls", null, "Ex Machina"]);
    expect(out.picks).toBe(limit);
    expect(status(P, out)).toBe("lost");
  });

  it("opens a board saved under the old seven-pick limit, ending it at today's limit", () => {
    const old: Move[] = ["Catch Me If You Can", null, "Ghostbusters", null, "The Green Mile", null, "Galaxy Quest", "Die Hard", null, "Sense and Sensibility", "Love Actually"];
    const play = restore(P, old);
    expect(play.picks).toBe(limit);
    expect(status(P, play)).toBe("lost");
    expect(restore(P, [...old, null, "Mean Girls", null, "Ex Machina"]).picks).toBe(limit);
  });

  it("restores saved moves, including undos and older plain trails", () => {
    const moves: Move[] = ["Catch Me If You Can", null, "Galaxy Quest"];
    expect(restore(P, moves)).toEqual(playOf(moves));
    expect(restore(P, ["Galaxy Quest", "Love Actually"]).trail).toEqual(["Galaxy Quest", "Love Actually"]);
    expect(restore(P, null)).toEqual(fresh());
    expect(() => restore(P, ["Barbie"])).toThrow();
    expect(() => restore(P, [null])).toThrow();
    expect(() => restore(P, [3])).toThrow();
  });
});

describe("scoring", () => {
  const oneUndo = playOf(["Catch Me If You Can", null, ...SHORTEST]);
  const longer = playOf(["Ghostbusters", ...SHORTEST]);
  const threeUndos = playOf(["Catch Me If You Can", null, "Ghostbusters", null, "The Green Mile", null, "Galaxy Quest"]);

  it("scores 100 for the shortest trail and 40 (Cleared) on the last pick", () => {
    expect(scoreOf(P, playOf(SHORTEST))).toMatchObject({ score: 100, perfect: true, scoreLabel: "4 picks · par 4" });
    expect(scoreOf(P, oneUndo)).toMatchObject({ score: 40, perfect: false, scoreLabel: "5 picks · par 4" });
    expect(scoreOf(P, longer)).toMatchObject({ score: 40, extra: 1, scoreLabel: "5 picks · par 4" });
    expect(status(P, threeUndos)).toBe("playing");
    expect(threeUndos.picks).toBe(4);
  });

  it("scores running out of picks as a loss", () => {
    const lost = playOf([
      "Catch Me If You Can", null, "Ghostbusters", null, "The Green Mile", null,
      "Galaxy Quest", "Die Hard",
    ]);
    expect(lost.picks).toBe(limit);
    expect(status(P, lost)).toBe("lost");
    expect(scoreOf(P, lost)).toMatchObject({ score: 0, perfect: false, scoreLabel: "Out of tries" });
  });

  it("shares paw prints and puffs for undone picks, without naming any movie or actor", () => {
    expect(shareBody(P, playOf(SHORTEST))).toBe("🎬🐾🎞️🐾🎞️🐾🎞️🐾🏁\nPurrfect: not a single wasted pick.");
    expect(shareBody(P, oneUndo)).toBe("🎬🐾💨🐾🎞️🐾🎞️🐾🎞️🐾🏁\nSniffed out the finish with 1 extra pick.");
    for (const play of [oneUndo, longer]) {
      for (const movie of Object.keys(P.cast)) expect(shareBody(P, play)).not.toContain(movie);
      for (const actor of Object.values(P.cast).flat()) expect(shareBody(P, play)).not.toContain(actor);
    }
  });
});
