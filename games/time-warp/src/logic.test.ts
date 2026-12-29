import { describe, expect, it } from "vitest";
import { findRepeats, normalizeKey } from "@purrhaps/core";
import { pairs, permutation } from "@purrhaps/play/pairs";
import levelFile from "../../../content/levels/time-warp.json";
import { contentKeys, parsePuzzle } from "./content";
import pkg from "../package.json";
import { INTRO } from "./demo";
import { marks, NEAR_MISS_RIGHT, NEAR_MISS_SCORE, orderResult, outcomeOf, PASS_SCORE, SECOND_TRY_SCORES, TRIES, timeline, trueOrder, yourOrder } from "./logic";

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

describe("outcomeOf", () => {
  const sorted = [...identity];
  it("is Purrfect only when the first submission is right", () => {
    expect(outcomeOf([sorted])).toMatchObject({ score: 100, perfect: true, outcome: "won", scoreLabel: "Score 100" });
    expect(outcomeOf([[0, 1, 2, 3, 4, 5, 7, 6], sorted])).toMatchObject({ perfect: false });
  });

  it("scores a second-submission fix by how close the first order was", () => {
    expect(TRIES).toBe(2);
    expect(SECOND_TRY_SCORES).toEqual([85, 70, 50]);
    // One milestone dropped in early pushes the rest along but is still one to move.
    expect(outcomeOf([[7, 0, 1, 2, 3, 4, 5, 6], sorted])).toMatchObject({ firstMisplaced: 1, score: 85, outcome: "won" });
    expect(outcomeOf([[1, 0, 2, 4, 3, 5, 6, 7], sorted])).toMatchObject({ firstMisplaced: 2, score: 70, outcome: "won" });
    expect(outcomeOf([[2, 1, 0, 4, 3, 5, 6, 7], sorted])).toMatchObject({ firstMisplaced: 3, score: 50, outcome: "won" });
    expect(outcomeOf([[...identity].reverse(), sorted])).toMatchObject({ score: PASS_SCORE, outcome: "won", scoreLabel: "Score 50" });
  });

  it("clears a near miss: still wrong after both, but 6 of 8 in the right spot", () => {
    expect(NEAR_MISS_RIGHT).toBe(6);
    expect(NEAR_MISS_SCORE).toBe(30);
    const twoSwapped = [0, 1, 2, 3, 4, 5, 7, 6];
    expect(outcomeOf([[1, 0, 2, 3, 4, 5, 6, 7], twoSwapped])).toMatchObject({
      right: 6, score: 30, outcome: "won", perfect: false, scoreLabel: "6/8 in the right spot",
    });
    // Two non-adjacent milestones swapped is still 6 in the right spot.
    expect(outcomeOf([[...identity].reverse(), [5, 1, 2, 3, 4, 0, 6, 7]])).toMatchObject({ score: 30, outcome: "won" });
  });

  it("is Knocked off below 6 in the right spot, and says how close it got", () => {
    expect(outcomeOf([[1, 0, 2, 3, 4, 5, 6, 7], [0, 1, 2, 3, 4, 6, 7, 5]])).toMatchObject({
      right: 5, score: 0, outcome: "lost", scoreLabel: "5/8 in the right spot",
    });
    expect(outcomeOf([[...identity].reverse(), [...identity].reverse()])).toMatchObject({ score: 0, scoreLabel: "0/8 in the right spot" });
  });

  it("leaves a board saved by the old one-try game as it was: no near-miss credit", () => {
    expect(outcomeOf([[0, 1, 2, 3, 4, 5, 7, 6]])).toMatchObject({ score: 0, outcome: "lost" });
  });

  it("explains the score plainly", () => {
    const copy = [pkg.purrhaps.rules, ...INTRO.rules, ...INTRO.demo.map((d) => d.caption)].join(" ");
    expect(pkg.purrhaps.maxTries).toBe(TRIES);
    for (const n of [100, ...SECOND_TRY_SCORES, NEAR_MISS_SCORE]) expect(pkg.purrhaps.rules).toContain(String(n));
    expect(pkg.purrhaps.rules).toContain(`${NEAR_MISS_RIGHT} or more of the 8 in the right spot`);
    expect(INTRO.rules.join(" ")).toContain(`${NEAR_MISS_RIGHT} or more of the 8 in the right spot scores ${NEAR_MISS_SCORE}`);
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

  it("reports the full result payload, one spoiler-free row per submission", () => {
    expect(orderResult([order, identity])).toEqual({
      outcome: "won", scoreLabel: "Score 70", score: 70, perfect: false,
      shareBody: "🕰️ Time Warp\n🟧🟧🟪🟪⬛🟧🟧🟧\n🟪🟪🟪🟪🟪🟪🟪🟪\n😼 Timeline fixed 🐾",
    });
    const body = orderResult([order, order]).shareBody;
    expect(body).toContain("Lost in time");
    expect(orderResult([order, [0, 1, 2, 3, 4, 5, 7, 6]]).shareBody).toMatch(/So close 🐾$/u);
    for (const e of entries) expect(body).not.toContain(e.label.split(" ")[0]);
  });
});

describe("levels", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "time-warp").map((p) => p.puzzle));

  it("are three named Time Warp levels", () => {
    expect(levelFile.game).toBe("time-warp");
    expect(levelFile.levels.map((l) => l.name.trim().length > 0)).toEqual([true, true, true]);
  });

  it.each(levelFile.levels)("$name passes puzzle validation", ({ puzzle }) => {
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });

  it("reuse no queued answer, content or milestone, so any could become a day", () => {
    const keyed = [...queued, ...levelFile.levels.map((l) => l.puzzle)]
      .map((raw, i) => ({ puzzleNumber: i + 1, slot: 1, game: "time-warp", keys: contentKeys(parsePuzzle(raw)) }));
    expect(findRepeats(keyed)).toEqual([]);
    const used = new Set(queued.flatMap((raw) => parsePuzzle(raw).entries.map((e) => normalizeKey(e.label))));
    const labels = levelFile.levels.flatMap((l) => parsePuzzle(l.puzzle).entries.map((e) => normalizeKey(e.label)));
    expect(labels.filter((label) => used.has(label))).toEqual([]);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
