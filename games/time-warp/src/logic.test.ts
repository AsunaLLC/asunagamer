import { describe, expect, it } from "vitest";
import { findRepeats, normalizeKey } from "@purrhaps/core";
import { pairs, permutation } from "@purrhaps/play/pairs";
import playtest from "../../../content/playtest/time-warp.json";
import { contentKeys, parsePuzzle } from "./content";
import pkg from "../package.json";
import { INTRO } from "./demo";
import { marks, orderResult, PASS_OUT_OF_PLACE, PASS_SCORE, scoreOrder, shareBody, timeline, trueOrder, yourOrder } from "./logic";

const identity = [0, 1, 2, 3, 4, 5, 6, 7];

const puzzle = parsePuzzle({
  entries: [
    { label: "Toy Story opens in the US", date: "1995-11-22" },
    { label: "Titanic opens in the US", date: "1997-12-19" },
    { label: "First YouTube video uploaded", date: "2005-04-23" },
    { label: "First iPhone goes on sale in the US", date: "2007-06-29" },
    { label: "Minecraft 1.0 releases", date: "2011-11-18" },
    { label: "The Avengers opens in the US", date: "2012-05-04" },
    { label: "Frozen opens in the US", date: "2013-11-27" },
    { label: "Black Panther opens in the US", date: "2018-02-16" },
  ],
});

it("shows the payload's milestones in true order with full dates", () => {
  const { entries } = timeline(puzzle);
  expect(entries.map((e) => e.label)).toEqual(puzzle.entries.map((e) => e.label));
  expect(entries[0]!.value).toBe("Nov 22, 1995");
  expect(entries[7]!.value).toBe("Feb 16, 2018");
});

it("rejects payloads that are not eight distinct milestones, earliest first", () => {
  const entries = puzzle.entries;
  expect(() => parsePuzzle({ entries: entries.slice(1) })).toThrow(/exactly 8/);
  expect(() => parsePuzzle({ entries: [entries[1], entries[0], ...entries.slice(2)] })).toThrow(/earliest first/);
  expect(() => parsePuzzle({ entries: [{ ...entries[0], date: "Nov 1995" }, ...entries.slice(1)] })).toThrow(/YYYY-MM-DD/);
  expect(() => parsePuzzle({ seed: 3 })).toThrow();
});

it("keys content by its milestones", () => {
  expect(contentKeys(puzzle).options).toHaveLength(8);
  expect(contentKeys(puzzle).answer).toContain("Toy Story opens in the US > Titanic");
});

it("preserves partial credit and rejects duplicate saved picks", () => {
  expect(pairs([0, 1, 2, 3, 4, 5, 7, 6])).toBe(27);
  expect(pairs([2, 1, 0])).toBe(0);
  expect(permutation([0, 1, 1], 3)).toBe(false);
});

describe("scoreOrder", () => {
  it("scores by milestones out of place, shown to players as a plain score", () => {
    expect(scoreOrder(identity)).toEqual({
      misplaced: 0, score: 100, perfect: true, outcome: "won", scoreLabel: "Score 100",
    });
    expect(scoreOrder([...identity].reverse())).toMatchObject({ misplaced: 7, score: 10, perfect: false, outcome: "lost" });
    expect(scoreOrder([0, 1, 2, 3, 4, 5, 7, 6])).toMatchObject({ misplaced: 1, score: 85, outcome: "won", scoreLabel: "Score 85" });
    // One milestone dropped in early pushes the rest along but is still one to move.
    expect(scoreOrder([7, 0, 1, 2, 3, 4, 5, 6])).toMatchObject({ misplaced: 1, score: 85 });
  });

  it("beats Mewtex with 2 or fewer out of place, which players see as a score of 65 or more", () => {
    expect(PASS_OUT_OF_PLACE).toBe(2);
    expect(PASS_SCORE).toBe(65);
    expect(scoreOrder([1, 0, 2, 4, 3, 5, 6, 7])).toMatchObject({ misplaced: 2, score: 65, outcome: "won", scoreLabel: "Score 65" });
    expect(scoreOrder([2, 1, 0, 4, 3, 5, 6, 7])).toMatchObject({ misplaced: 3, score: 30, outcome: "lost", scoreLabel: "Score 30" });
    expect(scoreOrder([4, 3, 2, 1, 0, 5, 6, 7])).toMatchObject({ misplaced: 4, score: 20, outcome: "lost", scoreLabel: "Score 20" });
  });

  it("explains the score plainly, with the real pass line", () => {
    const copy = [pkg.purrhaps.rules, ...INTRO.rules, ...INTRO.demo.map((d) => d.caption)].join(" ");
    expect(pkg.purrhaps.rules).toContain(`${PASS_SCORE} or more beats Mewtex`);
    expect(copy).toContain("perfect order scores 100");
    expect(copy).not.toMatch(/pairs?\b|out of place|pounce|purrfect/i);
  });
});

describe("review", () => {
  const { entries } = timeline(puzzle);
  const order = [1, 0, 2, 3, 7, 4, 5, 6];

  it("marks each slot by how far it is from home", () => {
    expect(marks(order)).toEqual(["near", "near", "hit", "hit", "miss", "near", "near", "near"]);
  });

  it("pairs the player's order with the real timeline", () => {
    expect(yourOrder(order, entries)[4]).toEqual({
      slot: 5, label: "Black Panther opens in the US", value: "Feb 16, 2018", mark: "miss", other: 8,
    });
    expect(trueOrder(order, entries)[7]).toEqual({
      slot: 8, label: "Black Panther opens in the US", value: "Feb 16, 2018", mark: "miss", other: 5,
    });
    expect(trueOrder(order, entries).map((r) => r.mark)).toEqual(
      ["near", "near", "hit", "hit", "near", "near", "near", "miss"],
    );
  });

  it("reports the full result payload", () => {
    expect(orderResult(order)).toEqual({
      outcome: "won", scoreLabel: "Score 65", score: 65, perfect: false,
      shareBody: "🕰️ 🟧🟧🟪🟪⬛🟧🟧🟧 🐾",
    });
  });

  it("shares a spoiler-free row of squares", () => {
    const body = shareBody(order);
    expect(body).toBe("🕰️ 🟧🟧🟪🟪⬛🟧🟧🟧 🐾");
    for (const e of entries) expect(body).not.toContain(e.label.split(" ")[0]);
  });
});

describe("playtest levels", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "time-warp").map((p) => p.puzzle));

  it("are three named Time Warp levels", () => {
    expect(playtest.game).toBe("time-warp");
    expect(playtest.levels.map((l) => l.name.trim().length > 0)).toEqual([true, true, true]);
  });

  it.each(playtest.levels)("$name passes puzzle validation", ({ puzzle }) => {
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });

  it("reuse no queued answer, content or milestone, so any could become a day", () => {
    const keyed = [...queued, ...playtest.levels.map((l) => l.puzzle)]
      .map((raw, i) => ({ puzzleNumber: i + 1, slot: 1, game: "time-warp", keys: contentKeys(parsePuzzle(raw)) }));
    expect(findRepeats(keyed)).toEqual([]);
    const used = new Set(queued.flatMap((raw) => parsePuzzle(raw).entries.map((e) => normalizeKey(e.label))));
    const labels = playtest.levels.flatMap((l) => parsePuzzle(l.puzzle).entries.map((e) => normalizeKey(e.label)));
    expect(labels.filter((label) => used.has(label))).toEqual([]);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
