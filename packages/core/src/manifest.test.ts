import { describe, expect, it } from "vitest";
import { gameEntryPath, ManifestError, manifestPath, parseManifest } from "./manifest";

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
    expect(gameEntryPath(valid.game)).toBe("games/word-hunt/0.1.0/index.html");
  });
});
