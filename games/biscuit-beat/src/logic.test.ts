import { describe, expect, it } from "vitest";
import {
  barMs,
  calibrationOffset,
  CREDIT,
  EXTRA_TAP_COST,
  gradeOf,
  isValidPuzzle,
  judgedStartMs,
  judgeSection,
  nearestBeatError,
  newState,
  pawIndex,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  sectionNotes,
  sectionSpan,
  sectionStartBar,
  type State,
  statusOf,
  stepMs,
  summarize,
  type Tap,
  totalBars,
  totalBeats,
  WINDOW_MS,
} from "./logic";

const PUZZLE: Puzzle = {
  tempo: 100,
  key: 0,
  mode: "major",
  sections: [
    { ring: "L.R.L.R.", cards: "CF" },
    { ring: "LR......", cards: "FC" },
    { ring: "L..R..L.", cards: "CC" },
    { ring: "R.L.....", cards: "FF" },
  ],
};

/** Every note hit `error` ms off, with the right paw (or the printed paw when `ignoreFlip`). */
function tapsFor(puzzle: Puzzle, s: number, error = 0, ignoreFlip = false): Tap[] {
  return sectionNotes(puzzle, s).map((n) => [n.t + error, pawIndex(ignoreFlip ? n.shown : n.paw)]);
}

const allSections = (puzzle: Puzzle, error = 0): State => ({
  v: 1,
  offsetMs: 0,
  sections: puzzle.sections.map((_, s) => tapsFor(puzzle, s, error)),
});

describe("puzzle validation", () => {
  it("accepts a well-formed day", () => {
    expect(puzzleProblem(PUZZLE)).toBeNull();
  });
  const section = { ring: "L.R.L.R.", cards: "CF" };
  const base = { tempo: 100, key: 0, mode: "major", sections: [section, section, section, section] };
  it.each([
    ["not an object", null],
    ["tempo too fast", { ...base, tempo: 113 }],
    ["tempo too slow", { ...base, tempo: 79 }],
    ["fractional tempo", { ...base, tempo: 100.5 }],
    ["bad key", { ...base, key: 12 }],
    ["bad mode", { ...base, mode: "dorian" }],
    ["too few sections", { ...base, sections: [section, section, section] }],
    ["too many sections", { ...base, sections: Array(9).fill(section) }],
    ["ring too short", { ...base, sections: [{ ring: "L.R.", cards: "CF" }, section, section, section] }],
    ["ring with a bad symbol", { ...base, sections: [{ ring: "L.R.X.R.", cards: "CF" }, section, section, section] }],
    ["one print", { ...base, sections: [{ ring: "L.......", cards: "CF" }, section, section, section] }],
    ["eight prints", { ...base, sections: [{ ring: "LRLRLRLR", cards: "CF" }, section, section, section] }],
    ["one paw only", { ...base, sections: [{ ring: "L.L.L.L.", cards: "CF" }, section, section, section] }],
    ["one lap", { ...base, sections: [{ ring: "L.R.L.R.", cards: "C" }, section, section, section] }],
    ["bad card", { ...base, sections: [{ ring: "L.R.L.R.", cards: "CX" }, section, section, section] }],
    ["opens on a flip", { ...base, sections: [{ ring: "L.R.L.R.", cards: "FC" }, section, section, section] }],
    ["no flips", { ...base, sections: Array(4).fill({ ring: "L.R.L.R.", cards: "CC" }) }],
    ["nearly all flips", { ...base, sections: [section, ...Array(3).fill({ ring: "L.R.L.R.", cards: "FF" })] }],
  ])("rejects %s", (_, p) => {
    expect(isValidPuzzle(p)).toBe(false);
  });
});

describe("timeline", () => {
  it("opens with one count-in bar, then plays every section's judged laps back to back", () => {
    expect(sectionStartBar(PUZZLE, 0)).toBe(1);
    expect(sectionStartBar(PUZZLE, 1)).toBe(3);
    expect(judgedStartMs(PUZZLE, 1)).toBe(3 * barMs(100));
    expect(totalBars(PUZZLE)).toBe(10);
    expect(totalBeats(PUZZLE)).toBe(4 * 2 + 2 * 2 + 3 * 2 + 2 * 2);
  });
  it("swaps paws on flip laps only", () => {
    const notes = sectionNotes(PUZZLE, 0);
    expect(notes.map((n) => n.paw).join("")).toBe("LRLRRLRL");
    expect(notes.map((n) => n.shown).join("")).toBe("LRLRLRLR");
    expect(notes[4]).toMatchObject({ lap: 1, slot: 0, flip: true, t: barMs(100) });
    expect(notes[1]!.t).toBe(2 * stepMs(100));
  });
});

describe("judging", () => {
  it.each([
    [0, "purrfect"],
    [WINDOW_MS.purrfect, "purrfect"],
    [WINDOW_MS.purrfect + 0.1, "good"],
    [WINDOW_MS.good, "good"],
    [WINDOW_MS.good + 0.1, "sloppy"],
    [WINDOW_MS.sloppy, "sloppy"],
    [WINDOW_MS.sloppy + 0.1, "miss"],
  ] as const)("an error of %s ms is %s", (err, grade) => {
    expect(gradeOf(err)).toBe(grade);
  });

  it("matches early and late taps and reports the signed error", () => {
    const taps: Tap[] = [[-30, 0], [2 * stepMs(100) + 60, 1]];
    const r = judgeSection(PUZZLE, 0, taps);
    expect(r.hits[0]).toMatchObject({ grade: "purrfect", error: -30 });
    expect(r.hits[1]).toMatchObject({ grade: "good", error: 60 });
    expect(r.hits[2]!.grade).toBe("miss");
    expect(r.extra).toBe(0);
    expect(r.credit).toBeCloseTo(CREDIT.purrfect + CREDIT.good);
  });

  it("treats the printed paw on a flip lap as a wrong-paw miss plus an extra tap", () => {
    const r = judgeSection(PUZZLE, 0, tapsFor(PUZZLE, 0, 0, true));
    const flipLap = r.hits.filter((h) => h.note.flip);
    expect(flipLap.every((h) => h.grade === "miss" && h.wrongPaw)).toBe(true);
    expect(r.extra).toBe(4);
    expect(r.laps[0]!.credit).toBe(4);
    expect(r.laps[1]!.credit).toBe(0);
    expect(r.credit).toBe(4 - 4 * EXTRA_TAP_COST);
  });

  it("charges for double taps and stray taps but never goes below zero", () => {
    const double: Tap[] = [[0, 0], [5, 0]];
    expect(judgeSection(PUZZLE, 0, double).extra).toBe(1);
    const mash: Tap[] = Array.from({ length: 40 }, (_, i) => [i * 20, 1]);
    expect(judgeSection(PUZZLE, 0, mash).credit).toBe(0);
  });

  it("leaves notes ungraded until their window closes", () => {
    const r = judgeSection(PUZZLE, 0, [], 0);
    expect(r.hits[0]!.grade).toBeNull();
    expect(judgeSection(PUZZLE, 0, [], WINDOW_MS.sloppy + 1).hits[0]!.grade).toBe("miss");
  });
});

describe("scoring", () => {
  it("is still playing until every section has been started", () => {
    const state = allSections(PUZZLE);
    state.sections.pop();
    expect(statusOf(PUZZLE, state)).toBe("playing");
    expect(resultOf(PUZZLE, state)).toBeNull();
  });

  it("a flawless run is a Purrfect 100", () => {
    const r = resultOf(PUZZLE, allSections(PUZZLE))!;
    expect(r).toMatchObject({ outcome: "won", tries: 1, score: 100, perfect: true });
    expect(r.scoreLabel).toBe("100% on the beat");
  });

  it("one extra tap costs the Purrfect and caps the score at 99", () => {
    const state = allSections(PUZZLE);
    state.sections[3]!.push([1500, 0]);
    const r = resultOf(PUZZLE, state)!;
    expect(r.perfect).toBe(false);
    expect(r.score).toBeLessThanOrEqual(99);
  });

  it("all good hits are 60% on the beat, Cleared at a score of 50", () => {
    const r = resultOf(PUZZLE, allSections(PUZZLE, 60))!;
    expect(r).toMatchObject({ outcome: "won", score: 50, perfect: false, scoreLabel: "60% on the beat" });
  });

  it("all sloppy hits are 25%, just above the chance line", () => {
    const r = resultOf(PUZZLE, allSections(PUZZLE, -100))!;
    expect(r).toMatchObject({ outcome: "won", score: 6, perfect: false, scoreLabel: "25% on the beat" });
  });

  it("no hits at all are Knocked off", () => {
    const r = resultOf(PUZZLE, { ...allSections(PUZZLE), sections: PUZZLE.sections.map(() => []) })!;
    expect(r).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "0% on the beat" });
  });

  it("counts flips kneaded with the swapped paw", () => {
    const s = summarize(PUZZLE, allSections(PUZZLE));
    expect(s.flips).toEqual({ hit: 4 + 2 + 4, total: 10 });
    expect(s.meanError).toBe(0);
  });

  it("a section that was started but left counts as played, with its notes missed", () => {
    const state = allSections(PUZZLE);
    state.sections[3] = [];
    const s = summarize(PUZZLE, state);
    expect(statusOf(PUZZLE, state)).not.toBe("playing");
    expect(s.counts.miss).toBe(4);
  });

  it("shares one row of lap squares per pattern, with no prints or text, and a single-line label", () => {
    const r = resultOf(PUZZLE, allSections(PUZZLE, 50))!;
    expect(r.shareBody.length).toBeLessThanOrEqual(600);
    expect(r.shareBody).toBe(Array(4).fill("🐾 🟧🟧").join("\n"));
    // The host only forwards plain emoji grids.
    expect(r.shareBody).toMatch(/^[\p{Extended_Pictographic}\uFE0F \n]+$/u);
    expect(r.scoreLabel!.length).toBeLessThanOrEqual(80);
    expect(r.scoreLabel).not.toMatch(/\n/);
  });
});

describe("restoring", () => {
  it.each([null, 3, "x", [], { sections: "no" }, { offsetMs: "late" }])("starts fresh from junk: %j", (junk) => {
    const state = restoreState(junk, PUZZLE);
    expect(state.sections).toEqual([]);
    expect(state.offsetMs).toBeNull();
  });

  it("drops malformed and out-of-span taps, sorts and caps", () => {
    const { from, to } = sectionSpan(PUZZLE, 0);
    const saved = {
      offsetMs: 900,
      sections: [
        [[300, 1], [-10, 0], ["1", 0], [5, 2], [from - 1, 0], [to, 1], [Number.NaN, 0], [1, 0, 3]],
        [],
        [],
        [],
        [[0, 0]],
      ],
    };
    const state = restoreState(saved, PUZZLE);
    expect(state.offsetMs).toBe(300);
    expect(state.sections).toHaveLength(4);
    expect(state.sections[0]).toEqual([[-10, 0], [300, 1]]);
  });

  it("round-trips a real state", () => {
    const state = allSections(PUZZLE, 12.34);
    state.offsetMs = -42;
    expect(restoreState(JSON.parse(JSON.stringify(state)), PUZZLE).sections[0]![0]).toEqual([12.3, 0]);
    expect(restoreState(state, PUZZLE).offsetMs).toBe(-42);
  });

  it("new state is unplayed", () => {
    expect(statusOf(PUZZLE, newState())).toBe("playing");
  });
});

describe("calibration", () => {
  it("measures against the nearest beat", () => {
    expect(nearestBeatError(830, 800)).toBe(30);
    expect(nearestBeatError(1580, 800)).toBe(-20);
  });
  it("takes the median so one wild tap doesn't skew it", () => {
    expect(calibrationOffset([40, 42, 38, 45, 41, -250, 39, 44])).toBe(41);
  });
  it("needs enough taps near the beat", () => {
    expect(calibrationOffset([10, 12, 400, -500])).toBeNull();
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "biscuit-beat").map((p) => [file, p] as const));
  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, d) => expect(puzzleProblem(d.puzzle)).toBeNull());
});
