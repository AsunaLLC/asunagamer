/**
 * Playtest levels (content/playtest/curiosity.json): fresh fact files for the
 * local speedrun, never the queued daily. Each one must be a valid daily
 * payload that could later be promoted to a real day, and the bots in sim.ts
 * must rate it as fair and no easier than the average daily file.
 * Per-level numbers are recorded in PLAYTEST.md.
 */
import { describe, expect, it } from "vitest";
import playtest from "../../../content/playtest/curiosity.json";
import CANDIDATES from "./candidates.json";
import { contentKeys, parsePuzzle } from "./content";
import { isValidPuzzle, type Puzzle } from "./logic";
import { normalize } from "./match";
import { fileFromPuzzle, MAX_TRIES, naiveBot, simulate, skipperBot, strongBot, typicalBot } from "./sim";

const queued = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "curiosity")
  .map((p) => p.puzzle);

/** The typical bot's win rate across today's file and 59 generated ones (difficulty.test.ts). */
const AVERAGE_TYPICAL_WIN = 0.6;
const SEEDS = 40;

const levels = playtest.levels.map((l) => ({ name: l.name, puzzle: l.puzzle as unknown as Puzzle }));

describe("playtest levels", () => {
  it("are three fresh levels for this game", () => {
    expect(playtest.game).toBe("curiosity");
    expect(levels.map((l) => l.name)).toEqual(["Approachable", "Typical", "Hard"]);
  });

  it.each(levels)("$name is a valid daily payload", ({ puzzle }) => {
    expect(isValidPuzzle(puzzle)).toBe(true);
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });

  it.each(levels)("$name sources every row, offers its answer and never spells it out", ({ puzzle }) => {
    const p = puzzle as Puzzle & { fields: { sources?: string[] }[] };
    for (const f of p.fields) expect(f.sources?.length).toBeGreaterThan(0);
    expect(new Set(p.fields.map((f) => f.label)).size).toBe(p.fields.length);
    expect(CANDIDATES.names).toContain(p.answer);
    const words = p.accept.flatMap((a) => normalize(a).split(" ")).filter((w) => w.length > 3);
    for (const f of p.fields) for (const w of words) expect(` ${normalize(f.value)} `).not.toContain(` ${w} `);
  });

  it("use answers and content the queue hasn't used, and differ from each other", () => {
    const used = queued.map(contentKeys);
    const keys = levels.map((l) => contentKeys(l.puzzle));
    const answers = [...used, ...keys].map((k) => normalize(k.answer));
    const items = [...used, ...keys].flatMap((k) => k.options ?? []);
    expect(new Set(answers).size).toBe(answers.length);
    expect(new Set(items).size).toBe(items.length);
  });

  describe("difficulty", () => {
    const rows = levels.map(({ name, puzzle }) => {
      const file = fileFromPuzzle(puzzle);
      return {
        name,
        typical: simulate([file], typicalBot, SEEDS),
        naive: simulate([file], naiveBot, SEEDS),
        skipper: simulate([file], skipperBot, 1),
        strong: simulate([file], strongBot, 1),
      };
    });
    const today = queued[0] ? simulate([fileFromPuzzle(queued[0])], typicalBot, SEEDS) : null;
    console.table(
      Object.fromEntries(
        rows.map((r) => [
          r.name,
          {
            "typical win": r.typical.winRate,
            "typical Purrfect": r.typical.perfects / SEEDS,
            "typical median score": r.typical.medianScore,
            "naive win": r.naive.winRate,
            "skipper win": r.skipper.winRate,
            "strong tries": r.strong.medianTries,
          },
        ]),
      ),
    );
    if (today) console.log(`first daily file, typical: win ${today.winRate}, Purrfect ${today.perfects / SEEDS}`);

    it.each(rows)("$name is fair: a strong player wins with lives to spare, pouncing blind loses", (r) => {
      expect(r.strong.winRate).toBe(1);
      expect(MAX_TRIES - r.strong.medianTries).toBeGreaterThanOrEqual(2);
      expect(r.skipper.winRate).toBe(0);
    });

    it.each(rows)("$name is no easier than the average daily file", (r) => {
      expect(r.typical.winRate).toBeLessThanOrEqual(AVERAGE_TYPICAL_WIN);
      expect(r.naive.winRate).toBeLessThanOrEqual(0.4);
      if (today) {
        expect(r.typical.winRate).toBeLessThan(today.winRate);
        expect(r.typical.perfects).toBeLessThan(today.perfects);
      }
    });

    it("get harder from Approachable to Hard", () => {
      const wins = rows.map((r) => r.typical.winRate);
      expect(wins[0]).toBeGreaterThan(wins[1]!);
      expect(wins[1]).toBeGreaterThan(wins[2]!);
    });
  });
});
