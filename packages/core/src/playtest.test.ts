import { describe, expect, it } from "vitest";
import type { KeyedPuzzle } from "./content";
import {
  buildPlaytest,
  type PlaytestGameInput,
  parsePlaytestCatalog,
  parsePlaytestFile,
  parsePlaytestManifest,
  PLAYTEST_FIRST_NUMBER,
  playtestLevelId,
  playtestRepeats,
} from "./playtest";

const file = {
  game: "common-thread",
  levels: [
    { name: "Warm-up", puzzle: { answer: "TIDE" } },
    { name: "Tricky", puzzle: { answer: "LAMP" } },
  ],
};

describe("parsePlaytestFile", () => {
  it("accepts a file of two or more named levels", () => {
    expect(parsePlaytestFile(file, "common-thread.json")).toEqual(file);
  });

  it.each([
    ["not an object", [], "common-thread.json"],
    ["an unknown field", { ...file, note: "x" }, "common-thread.json"],
    ["a bad game id", { ...file, game: "../x" }, "../x.json"],
    ["a file named after another game", file, "fat-cat.json"],
    ["one level", { ...file, levels: [file.levels[0]] }, "common-thread.json"],
    ["levels that aren't a list", { ...file, levels: {} }, "common-thread.json"],
    ["a level with an unknown field", { ...file, levels: [file.levels[0], { ...file.levels[1], tagline: "x" }] }, "common-thread.json"],
    ["a nameless level", { ...file, levels: [file.levels[0], { puzzle: {} }] }, "common-thread.json"],
    ["an untrimmed name", { ...file, levels: [file.levels[0], { name: " Tricky", puzzle: {} }] }, "common-thread.json"],
    ["a duplicate name", { ...file, levels: [file.levels[0], { name: "warm-up", puzzle: {} }] }, "common-thread.json"],
    ["a level without a puzzle", { ...file, levels: [file.levels[0], { name: "Tricky" }] }, "common-thread.json"],
  ])("rejects %s", (_label, json, name) => {
    expect(() => parsePlaytestFile(json, name)).toThrow();
  });
});

const game = (id: string, fresh: PlaytestGameInput["fresh"], daily: PlaytestGameInput["daily"] = []): PlaytestGameInput => ({
  game: { id, version: "1.0.0" },
  title: id.toUpperCase(),
  maxTries: 6,
  rules: `Play ${id}.`,
  fresh,
  daily,
});

describe("buildPlaytest", () => {
  const { catalog, manifests } = buildPlaytest([
    game("common-thread", file.levels),
    game("fat-cat", [], [{ puzzleNumber: 2, puzzleId: "fat-cat", puzzle: { cat: 1 } }, { puzzleNumber: 5, puzzleId: "fat-cat@2026-12-16T10:00:00Z", puzzle: { cat: 2 } }]),
    game("ricochet", []),
  ]);

  it("lists games in the given order with fresh levels first, daily puzzles as the fallback, and skips games with neither", () => {
    expect(catalog.games.map((g) => [g.game.id, g.levels.map((l) => `${l.name}:${l.source}`)])).toEqual([
      ["common-thread", ["Warm-up:fresh", "Tricky:fresh"]],
      ["fat-cat", ["Daily #2:daily", "Daily #5:daily"]],
    ]);
  });

  it("numbers levels from PLAYTEST_FIRST_NUMBER, past any real day", () => {
    expect(catalog.games.flatMap((g) => g.levels.map((l) => l.puzzleNumber))).toEqual([
      PLAYTEST_FIRST_NUMBER,
      PLAYTEST_FIRST_NUMBER + 1,
      PLAYTEST_FIRST_NUMBER + 2,
      PLAYTEST_FIRST_NUMBER + 3,
    ]);
  });

  it("emits one manifest per level that the host's own parser accepts, keeping daily puzzle ids", () => {
    expect(manifests).toHaveLength(4);
    for (const m of manifests) expect(parsePlaytestManifest(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(parsePlaytestCatalog(JSON.parse(JSON.stringify(catalog)))).toEqual(catalog);
    expect(manifests[1]!.puzzle).toMatchObject({ slot: 1, puzzleId: "common-thread", rules: "Play common-thread.", puzzle: { answer: "LAMP" } });
    expect(manifests[3]!.puzzle.puzzleId).toBe("fat-cat@2026-12-16T10:00:00Z");
  });

  it("gives each level an id that changes with its payload and game version", () => {
    const ref = { id: "common-thread", version: "1.0.0" };
    expect(catalog.games[0]!.levels[0]!.id).toBe(playtestLevelId(ref, { answer: "TIDE" }));
    expect(playtestLevelId(ref, { answer: "TIDE" })).toMatch(/^common-thread\.[0-9a-f]{8}$/);
    expect(playtestLevelId(ref, { answer: "TIDE" })).not.toBe(playtestLevelId(ref, { answer: "LAMP" }));
    expect(playtestLevelId(ref, { answer: "TIDE" })).not.toBe(playtestLevelId({ ...ref, version: "1.0.1" }, { answer: "TIDE" }));
  });

  it("rejects a payload the host would reject", () => {
    expect(() => buildPlaytest([{ ...game("common-thread", file.levels), maxTries: 0 }])).toThrow(/maxTries/);
  });

  it("forwards optional lives: false into playtest catalog and manifests", () => {
    const built = buildPlaytest([{ ...game("common-thread", file.levels), lives: false }]);
    expect(built.catalog.games[0]?.lives).toBe(false);
    expect(built.manifests[0]?.puzzle.lives).toBe(false);
    expect(parsePlaytestCatalog(JSON.parse(JSON.stringify(built.catalog)))).toEqual(built.catalog);
    expect(parsePlaytestManifest(JSON.parse(JSON.stringify(built.manifests[0])))).toEqual(built.manifests[0]);
  });
});

describe("parsePlaytestManifest and parsePlaytestCatalog", () => {
  const { catalog, manifests } = buildPlaytest([game("common-thread", file.levels)]);
  const manifest = manifests[0]!;

  it.each([
    ["another schema", { ...manifest, schemaVersion: 2 }],
    ["a real day's number", { ...manifest, level: { ...manifest.level, puzzleNumber: 3 } }],
    ["a malformed level id", { ...manifest, level: { ...manifest.level, id: "common-thread" } }],
    ["an unknown source", { ...manifest, level: { ...manifest.level, source: "bank" } }],
    ["a level of another game", { ...manifest, level: { ...manifest.level, id: "fat-cat.0000abcd" } }],
    ["a puzzle without rules", { ...manifest, puzzle: { ...manifest.puzzle, rules: undefined } }],
  ])("rejects a manifest with %s", (_label, json) => {
    expect(() => parsePlaytestManifest(json)).toThrow();
  });

  it("rejects a catalog that lists a game or puzzle number twice", () => {
    expect(() => parsePlaytestCatalog({ ...catalog, games: [catalog.games[0], catalog.games[0]] })).toThrow(/duplicate/);
    const g = catalog.games[0]!;
    const twice = { ...g, levels: [g.levels[0], g.levels[0]] };
    expect(() => parsePlaytestCatalog({ ...catalog, games: [twice] })).toThrow(/duplicate playtest puzzleNumber/);
  });
});

describe("playtestRepeats", () => {
  const queued: KeyedPuzzle[] = [
    { puzzleNumber: 1, slot: 1, game: "common-thread", keys: { answer: "FIRE", options: ["cease", "brand"] } },
    { puzzleNumber: 2, slot: 3, game: "fat-cat", keys: { answer: "TIDE", options: ["tide"] } },
  ];
  const level = (where: string, answer: string, options: string[], g = "common-thread") => ({ game: g, where, keys: { answer, options } });

  it("allows fresh levels, even with another game's answer", () => {
    expect(playtestRepeats(queued, [level("L1", "TIDE", ["high", "low"]), level("L2", "LAMP", ["oil", "desk"])])).toEqual([]);
  });

  it("warns about a level that reuses a queued answer or content, or an earlier level's", () => {
    expect(
      playtestRepeats(queued, [
        level("L1", "fire!", ["x", "y"]),
        level("L2", "LAMP", ["Brand", "cease"]),
        level("L3", "lamp", ["oil"]),
      ]),
    ).toEqual([
      'L1 reuses the answer "fire!" from queued day #1',
      "L2 reuses the content of queued day #1",
      'L3 reuses the answer "lamp" from L2',
    ]);
  });
});
