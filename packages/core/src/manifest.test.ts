import { describe, expect, it } from "vitest";
import { catalogPath, gameEntryPath, ManifestError, manifestPath, parseCatalog, parseManifest } from "./manifest";

const valid = {
  schemaVersion: 1,
  puzzleNumber: 3,
  date: "2026-12-03",
  game: { id: "word-hunt", version: "0.1.0" },
  title: "Word Hunt",
  rules: "Guess the word.",
  maxTries: 6,
  puzzle: { answer: "crane" },
};

describe("parseManifest", () => {
  it("accepts a valid manifest", () => {
    expect(parseManifest(valid)).toEqual(valid);
  });

  it.each([
    ["wrong schema", { ...valid, schemaVersion: 2 }],
    ["bad puzzle number", { ...valid, puzzleNumber: 0 }],
    ["bad date", { ...valid, date: "Dec 3" }],
    ["path traversal in game id", { ...valid, game: { id: "../x", version: "1" } }],
    ["bad version", { ...valid, game: { id: "word-hunt", version: "1/../2" } }],
    ["too many tries", { ...valid, maxTries: 1000 }],
    ["missing puzzle", { ...valid, puzzle: undefined }],
    ["non-string tagline", { ...valid, tagline: 42 }],
    ["overlong tagline", { ...valid, tagline: "x".repeat(141) }],
    ["not an object", "nope"],
  ])("rejects %s", (_label, input) => {
    expect(() => parseManifest(input)).toThrow(ManifestError);
  });

  it("keeps an optional tagline", () => {
    expect(parseManifest({ ...valid, tagline: "Find the word." }).tagline).toBe("Find the word.");
    expect("tagline" in parseManifest(valid)).toBe(false);
  });

  it("builds CDN paths", () => {
    expect(manifestPath(7)).toBe("daily/7/manifest.json");
    expect(catalogPath()).toBe("daily/catalog.json");
    expect(gameEntryPath(valid.game)).toBe("games/word-hunt/0.1.0/index.html");
  });
});

describe("parseCatalog", () => {
  const entryA = {
    puzzleNumber: 1,
    date: "2026-12-16",
    game: { id: "word-hunt", version: "0.4.0" },
    title: "Pounce",
    tagline: "Pounce on the hidden word.",
    maxTries: 6,
  };
  const entryB = {
    puzzleNumber: 2,
    date: "2026-12-17",
    game: { id: "runout", version: "0.1.1" },
    title: "Runout",
    maxTries: 9,
  };

  it("accepts a valid catalog and sorts entries by puzzleNumber", () => {
    const parsed = parseCatalog({ schemaVersion: 1, entries: [entryB, entryA] });
    expect(parsed).toEqual({ schemaVersion: 1, entries: [entryA, entryB] });
  });

  it("accepts an empty catalog", () => {
    expect(parseCatalog({ schemaVersion: 1, entries: [] })).toEqual({ schemaVersion: 1, entries: [] });
  });

  it.each([
    ["not an object", null],
    ["wrong schema", { schemaVersion: 2, entries: [] }],
    ["non-array entries", { schemaVersion: 1, entries: {} }],
    ["invalid entry", { schemaVersion: 1, entries: [{ ...entryA, title: "" }] }],
    ["duplicate puzzleNumber", { schemaVersion: 1, entries: [entryA, { ...entryB, puzzleNumber: 1 }] }],
    ["duplicate game id", { schemaVersion: 1, entries: [entryA, { ...entryB, game: entryA.game }] }],
  ])("rejects %s", (_label, input) => {
    expect(() => parseCatalog(input)).toThrow(ManifestError);
  });
});
