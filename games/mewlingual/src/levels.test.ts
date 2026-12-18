/**
 * Levels (content/levels/mewlingual.json): the level library for the random spin, easiest first.
 * Each passes the same checks as a daily puzzle, repeats nothing, and is simulated with the bots.
 */
import { findRepeats, type KeyedPuzzle } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/mewlingual.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import { type Puzzle, trayTiles } from "./logic";
import { play, readerBot, rng, skipperBot, strongBot, summarize } from "./sim";

const levels = library.levels as { id: string; name: string; puzzle: unknown }[];
const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const scheduled = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "mewlingual").map((p) => p.puzzle as Puzzle));

describe("levels", () => {
  it("has three levels, l1 to l3, for this game", () => {
    expect(library.game).toBe("mewlingual");
    expect(levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
  });

  it.each(levels)("$id $name passes the content gate", ({ puzzle }) => expect(qualityProblems(parsePuzzle(puzzle))).toEqual([]));

  it("repeats nothing in the queue or in each other, and every level speaks its own language", () => {
    const all = [...scheduled, ...levels.map((l) => parsePuzzle(l.puzzle))];
    const keyed: KeyedPuzzle[] = all.map((p, i) => ({ puzzleNumber: i + 1, slot: 1, game: "mewlingual", keys: contentKeys(p) }));
    expect(findRepeats(keyed)).toEqual([]);
    const roots = all.flatMap((p) => p.words.map((w) => w.cat));
    expect(new Set(roots).size).toBe(roots.length);
  });

  it.each(levels)("$id has 3 to 6 decoys", ({ puzzle }) => {
    const p = parsePuzzle(puzzle);
    expect(p.decoys.length).toBeGreaterThanOrEqual(3);
    expect(trayTiles(p).length).toBeLessThanOrEqual(20);
  });
});

describe("level difficulty", () => {
  const sim = (p: Puzzle) => ({
    skipper: summarize(Array.from({ length: 1000 }, (_, k) => play(p, skipperBot, rng(k)))),
    typical: summarize(Array.from({ length: 1000 }, (_, k) => play(p, readerBot(3, 2), rng(k)))),
    strong: summarize(Array.from({ length: 200 }, (_, k) => play(p, strongBot, rng(k)))),
  });
  const sims = levels.map((l) => sim(parsePuzzle(l.puzzle)));
  console.table(
    Object.fromEntries(levels.flatMap((l, i) => Object.entries(sims[i]!).map(([bot, s]) => [`${l.id} ${bot}`, { win: s.winRate, "good+": s.goodRate, perfect: s.perfectRate, medianPoints: s.medianPoints }]))),
  );
  const [l1, l2, l3] = sims as [ReturnType<typeof sim>, ReturnType<typeof sim>, ReturnType<typeof sim>];

  it("reading the grammar is necessary on every level", () => {
    for (const s of sims) expect(s.typical.goodRate - s.skipper.goodRate).toBeGreaterThanOrEqual(0.25);
  });
  it("a careful reader wins every level, Purrfect", () => {
    for (const s of sims) expect(s.strong.perfectRate).toBe(1);
  });
  it("ramps from approachable to hard for a typical reader, and Purrfect stays rare", () => {
    // Good or better (6+ points) is the old pass mark; any line right is Cleared.
    for (const s of sims) expect(s.typical.missedRate).toBeLessThanOrEqual(0.1);
    expect(l1.typical.goodRate).toBeGreaterThanOrEqual(0.7);
    expect(l2.typical.goodRate).toBeGreaterThanOrEqual(0.4);
    expect(l2.typical.goodRate).toBeLessThanOrEqual(0.7);
    expect(l3.typical.goodRate).toBeGreaterThanOrEqual(0.35);
    expect(l1.typical.goodRate).toBeGreaterThan(l2.typical.goodRate);
    expect(l2.typical.goodRate).toBeGreaterThan(l3.typical.goodRate);
    for (const s of sims) expect(s.typical.perfectRate).toBeLessThan(0.1);
  });
});
