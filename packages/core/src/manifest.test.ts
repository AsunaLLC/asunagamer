import { describe, expect, it } from "vitest";
import { catalogPath, gameEntryPath, ManifestError, manifestPath, parseCatalog, parseManifest } from "./manifest";

const slot = (n: number, id: string, title: string) => ({
  slot: n,
  game: { id, version: "0.1.0" },
  puzzleId: id,
  title,
  rules: `Play ${title}.`,
  maxTries: 6,
  puzzle: { n },
});

const valid = {
  schemaVersion: 2,
  puzzleNumber: 3,
  date: "2026-12-18",
  note: "Bet you can't do all three.",
  puzzles: [slot(1, "common-thread", "Common Thread"), slot(2, "fat-cat", "Fat Cat"), slot(3, "ricochet", "Ricochet")],
};

describe("parseManifest", () => {
  it("keeps the day's free random game, and drops a malformed one without losing the day", () => {
    const freeLevel = { schemaVersion: 1, level: { id: "l2", name: "Two" }, puzzle: { ...valid.puzzles[0]!, slot: 1 } };
    expect(parseManifest({ ...valid, freeLevel }).freeLevel).toMatchObject({ level: { id: "l2" } });
    for (const bad of [null, {}, { ...freeLevel, level: { id: "../l2", name: "Two" } }]) {
      const day = parseManifest({ ...valid, freeLevel: bad });
      expect(day.puzzles).toHaveLength(3);
      expect(day).not.toHaveProperty("freeLevel");
    }
  });

  it("accepts a valid manifest", () => {
    expect(parseManifest(valid)).toEqual(valid);
  });

  const [a, b, c] = valid.puzzles;
  it.each([
    ["the v1 single-game schema", { ...valid, schemaVersion: 1 }],
    ["bad puzzle number", { ...valid, puzzleNumber: 0 }],
    ["bad date", { ...valid, date: "Dec 3" }],
    ["two puzzles", { ...valid, puzzles: [a, b] }],
    ["slots out of order", { ...valid, puzzles: [b, a, c] }],
    ["path traversal in game id", { ...valid, puzzles: [{ ...a, game: { id: "../x", version: "1" } }, b, c] }],
    ["bad version", { ...valid, puzzles: [a, { ...b, game: { id: "fat-cat", version: "1/../2" } }, c] }],
    ["puzzle id of another game", { ...valid, puzzles: [a, { ...b, puzzleId: "time-warp@2026-12-16T10:05:00Z" }, c] }],
    ["malformed puzzle id", { ...valid, puzzles: [a, { ...b, puzzleId: "fat-cat@yesterday" }, c] }],
    ["too many tries", { ...valid, puzzles: [a, b, { ...c, maxTries: 1000 }] }],
    ["non-boolean lives flag", { ...valid, puzzles: [a, b, { ...c, lives: "no" }] }],
    ["missing puzzle", { ...valid, puzzles: [a, b, { ...c, puzzle: undefined }] }],
    ["missing rules", { ...valid, puzzles: [a, b, { ...c, rules: undefined }] }],
    ["overlong tagline", { ...valid, puzzles: [{ ...a, tagline: "x".repeat(141) }, b, c] }],
    ["overlong note", { ...valid, note: "x".repeat(141) }],
    ["not an object", "nope"],
  ])("rejects %s", (_label, input) => {
    expect(() => parseManifest(input)).toThrow(ManifestError);
  });

  it("keeps optional taglines, notes and lives flags", () => {
    const parsed = parseManifest({ ...valid, puzzles: [{ ...a, tagline: "Find the word.", lives: false }, b, c] });
    expect(parsed.puzzles[0]?.tagline).toBe("Find the word.");
    expect(parsed.puzzles[0]?.lives).toBe(false);
    expect("tagline" in parsed.puzzles[1]!).toBe(false);
    expect("lives" in parsed.puzzles[1]!).toBe(false);
    const { note: _, ...noNote } = valid;
    expect("note" in parseManifest(noNote)).toBe(false);
  });

  it("builds CDN paths", () => {
    expect(manifestPath(7)).toBe("daily/7/manifest.json");
    expect(catalogPath()).toBe("daily/catalog.json");
    expect(gameEntryPath(a!.game)).toBe("games/common-thread/0.1.0/index.html");
  });
});

describe("parseCatalog", () => {
  const summary = ({ rules: _r, puzzle: _p, ...rest }: ReturnType<typeof slot>) => rest;
  const dayA = { puzzleNumber: 1, date: "2026-12-16", puzzles: valid.puzzles.map(summary) };
  const dayB = { puzzleNumber: 2, date: "2026-12-17", note: "Hi.", puzzles: valid.puzzles.map(summary) };

  it("accepts a valid catalog and sorts days by puzzleNumber", () => {
    expect(parseCatalog({ schemaVersion: 2, days: [dayB, dayA] })).toEqual({ schemaVersion: 2, days: [dayA, dayB] });
  });

  it("accepts an empty catalog", () => {
    expect(parseCatalog({ schemaVersion: 2, days: [] })).toEqual({ schemaVersion: 2, days: [] });
  });

  it.each([
    ["not an object", null],
    ["the v1 schema", { schemaVersion: 1, days: [] }],
    ["non-array days", { schemaVersion: 2, days: {} }],
    ["invalid puzzle", { schemaVersion: 2, days: [{ ...dayA, puzzles: [{ ...dayA.puzzles[0], title: "" }, ...dayA.puzzles.slice(1)] }] }],
    ["duplicate puzzleNumber", { schemaVersion: 2, days: [dayA, { ...dayB, puzzleNumber: 1 }] }],
  ])("rejects %s", (_label, input) => {
    expect(() => parseCatalog(input)).toThrow(ManifestError);
  });
});
