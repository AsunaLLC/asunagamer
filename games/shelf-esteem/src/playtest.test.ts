/**
 * The playtest levels in content/playtest/shelf-esteem.json: fresh shelves for
 * the local speedrun, held to the daily bar so any of them could be promoted
 * to a real day. Their sim numbers are recorded in PLAYTEST.md.
 */
import { findRepeats, type KeyedPuzzle } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import playtest from "../../../content/playtest/shelf-esteem.json";
import { contentKeys, parsePuzzle } from "./content";
import { boardOf, parseThing, type Puzzle } from "./logic";
import { gateFailures, profile, rows } from "./sim";

const RUNS = 400;
const levels = playtest.levels as { name: string; puzzle: unknown }[];

const queued = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "shelf-esteem");

describe("playtest levels", () => {
  it("are three named levels for this game", () => {
    expect(playtest.game).toBe("shelf-esteem");
    expect(levels.map((l) => l.name.length > 0 && l.name.length <= 24)).toEqual([true, true, true]);
    expect(new Set(levels.map((l) => l.name)).size).toBe(3);
  });

  it.each(levels)("$name passes the game's puzzle validation", ({ puzzle }) => {
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });

  it("never repeat a queued shelf, its things, or each other", () => {
    const keyed = (puzzle: unknown, puzzleNumber: number): KeyedPuzzle => ({
      puzzleNumber,
      slot: 1,
      game: "shelf-esteem",
      keys: contentKeys(parsePuzzle(puzzle)),
    });
    const all = [...queued.map((p, i) => keyed(p.puzzle, i + 1)), ...levels.map((l, i) => keyed(l.puzzle, 1000 + i))];
    expect(findRepeats(all)).toEqual([]);
  });

  it.each(levels)("$name: colour twins also differ in finish (spots or stripes)", ({ puzzle }) => {
    const p = puzzle as Puzzle;
    const things = p.shelf.flat().filter((t): t is string => t !== null);
    const patterned = (id: string) => ["pink", "purple"].includes(parseThing(id)!.color);
    for (const decoy of p.decoys) {
      const twin = things.find((t) => parseThing(t)!.kind === parseThing(decoy)!.kind);
      if (twin) expect(patterned(twin) || patterned(decoy), `${twin} / ${decoy}`).toBe(true);
    }
  });

  const results = levels.map((l) => profile([boardOf(parsePuzzle(l.puzzle))], RUNS));
  levels.forEach((l, i) => {
    console.log(`${l.name}:`);
    console.table(rows(results[i]!));
  });

  it.each(levels.map((l, i) => [l.name, results[i]!] as const))("%s passes every difficulty gate", (_, result) => {
    expect(gateFailures(result)).toEqual([]);
  });

  it("run from approachable to hard", () => {
    const typical = results.map((r) => r.typical.winRate);
    const strongPurrfect = results.map((r) => r.strong.perfect);
    expect(typical[0]!).toBeGreaterThan(typical[1]!);
    expect(typical[1]!).toBeGreaterThan(typical[2]!);
    expect(strongPurrfect[0]!).toBeGreaterThan(strongPurrfect[2]!);
  });
});
