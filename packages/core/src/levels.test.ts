import { describe, expect, it } from "vitest";
import type { KeyedPuzzle } from "./content";
import { buildLevels, findLevelRepeats, type LevelGameInput, parseLevelCatalog, parseLevelFile, parseLevelManifest } from "./levels";

const file = {
  game: "common-thread",
  levels: [
    { id: "l1", name: "Warm-up", puzzle: { answer: "TIDE" } },
    { id: "l2", name: "Tricky", puzzle: { answer: "LAMP" } },
    { id: "l3", name: "Sore loser", puzzle: { answer: "FORK" } },
  ],
};
const [l1, l2, l3] = file.levels as [(typeof file.levels)[0], (typeof file.levels)[0], (typeof file.levels)[0]];

describe("parseLevelFile", () => {
  it("accepts a file of three or more levels with ids and names", () => {
    expect(parseLevelFile(file, "common-thread.json")).toEqual(file);
  });

  it.each([
    ["not an object", [], "common-thread.json"],
    ["an unknown field", { ...file, note: "x" }, "common-thread.json"],
    ["a bad game id", { ...file, game: "../x" }, "../x.json"],
    ["a file named after another game", file, "fat-cat.json"],
    ["two levels", { ...file, levels: [l1, l2] }, "common-thread.json"],
    ["a level without an id", { ...file, levels: [l1, l2, { name: "x", puzzle: {} }] }, "common-thread.json"],
    ["a bad level id", { ...file, levels: [l1, l2, { ...l3, id: "L/3" }] }, "common-thread.json"],
    ["a duplicate id", { ...file, levels: [l1, l2, { ...l3, id: "l1" }] }, "common-thread.json"],
    ["a duplicate name", { ...file, levels: [l1, l2, { ...l3, name: "warm-up" }] }, "common-thread.json"],
    ["an untrimmed name", { ...file, levels: [l1, l2, { ...l3, name: " x" }] }, "common-thread.json"],
    ["a level with an unknown field", { ...file, levels: [l1, l2, { ...l3, tagline: "x" }] }, "common-thread.json"],
    ["a level without a puzzle", { ...file, levels: [l1, l2, { id: "l3", name: "x" }] }, "common-thread.json"],
  ])("rejects %s", (_label, json, name) => {
    expect(() => parseLevelFile(json, name)).toThrow();
  });
});

const input: LevelGameInput = {
  game: { id: "common-thread", version: "1.2.0" },
  title: "Common Thread",
  maxTries: 4,
  rules: "Find the word.",
  levels: file.levels,
};

describe("buildLevels", () => {
  it("publishes a catalog sorted by game and one manifest per level, both parsable", () => {
    const other: LevelGameInput = { ...input, game: { id: "catwalk", version: "0.1.0" }, title: "Catwalk", lives: false };
    const { catalog, manifests } = buildLevels([input, other, { ...input, game: { id: "empty", version: "1.0.0" }, levels: [] }]);
    expect(catalog.games.map((g) => g.game.id)).toEqual(["catwalk", "common-thread"]);
    expect(catalog.games[0]!.lives).toBe(false);
    expect(catalog.games[1]!.levels).toEqual([
      { id: "l1", name: "Warm-up" },
      { id: "l2", name: "Tricky" },
      { id: "l3", name: "Sore loser" },
    ]);
    expect(manifests).toHaveLength(6);
    const m = manifests.find((x) => x.puzzle.game.id === "common-thread" && x.level.id === "l2")!;
    expect(m.puzzle).toMatchObject({ slot: 1, puzzleId: "common-thread", puzzle: { answer: "LAMP" }, rules: "Find the word." });
    expect(parseLevelManifest(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(parseLevelCatalog(JSON.parse(JSON.stringify(catalog)))).toEqual(catalog);
  });

  it("rejects catalogs the host shouldn't trust", () => {
    const { catalog } = buildLevels([input]);
    expect(() => parseLevelCatalog({ ...catalog, schemaVersion: 2 })).toThrow();
    expect(() => parseLevelCatalog({ ...catalog, games: [catalog.games[0], catalog.games[0]] })).toThrow();
    expect(() => parseLevelCatalog({ ...catalog, games: [{ ...catalog.games[0], levels: [{ id: "../x", name: "x" }] }] })).toThrow();
  });
});

describe("findLevelRepeats", () => {
  const day = (answer: string, options: string[] = [answer]): KeyedPuzzle => ({
    puzzleNumber: 3,
    slot: 2,
    game: "common-thread",
    keys: { answer, options },
  });
  const level = (id: string, answer: string, options: string[] = [answer]) => ({
    game: "common-thread",
    where: `content/levels/common-thread.json level ${id}`,
    keys: { answer, options },
  });

  it("is empty when every level is new", () => {
    expect(findLevelRepeats([day("TIDE")], [level("l1", "LAMP"), level("l2", "FORK")])).toEqual([]);
  });

  it("reports a level that repeats a daily answer, or another level's answer or content", () => {
    expect(findLevelRepeats([day("Tide")], [level("l1", "tide")])).toEqual([
      'content/levels/common-thread.json level l1 and day #3 puzzle 2 share the answer "tide"',
    ]);
    expect(findLevelRepeats([], [level("l1", "LAMP", ["a", "b"]), level("l2", "FORK", ["b", "a"])])).toEqual([
      "content/levels/common-thread.json level l2 and content/levels/common-thread.json level l1 share the same content",
    ]);
  });

  it("lets other games use the same answer", () => {
    expect(findLevelRepeats([{ ...day("TIDE"), game: "fat-cat" }], [level("l1", "TIDE")])).toEqual([]);
  });
});
