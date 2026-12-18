import { describe, expect, it } from "vitest";
import {
  buildDayShareText,
  computeStats,
  formatResultScore,
  makePuzzleId,
  MemoryStore,
  normalizedScore,
  type PuzzleResult,
  ResultStore,
  SCORE_TIERS,
  scoreTier,
} from "./results";

function result(
  n: number,
  outcome: "won" | "lost",
  tries = 4,
  extras: Partial<PuzzleResult> = {},
): PuzzleResult {
  return {
    puzzleNumber: n,
    gameId: "common-thread",
    outcome,
    tries,
    maxTries: 6,
    shareBody: "",
    completedAt: "2026-12-01T00:00:00Z",
    ...extras,
  };
}

describe("ResultStore", () => {
  it("keeps the first result for a puzzle", () => {
    const store = new ResultStore(new MemoryStore());
    store.record(result(1, "won", 3));
    store.record(result(1, "lost", 6));
    expect(store.get("common-thread")?.outcome).toBe("won");
    expect(store.all()).toHaveLength(1);
  });

  it("keeps a returning game's puzzles apart", () => {
    const store = new ResultStore(new MemoryStore());
    const later = makePuzzleId("common-thread", "2027-01-02T03:04:05Z", false);
    expect(later).toBe("common-thread@2027-01-02T03:04:05Z");
    expect(makePuzzleId("common-thread", "2026-12-16T00:01:00Z", true)).toBe("common-thread");
    store.record(result(1, "won", 3));
    store.record(result(9, "lost", 6, { slot: 2, puzzleId: later }));
    expect(store.get("common-thread")?.outcome).toBe("won");
    expect(store.get(later)?.outcome).toBe("lost");
    store.saveGameState(later, { guesses: ["slate"] });
    expect(store.loadGameState("common-thread")).toBeNull();
    expect(store.all().map((r) => r.puzzleNumber)).toEqual([1, 9]);
  });

  it("ignores results whose puzzle id names another game", () => {
    const kv = new MemoryStore();
    kv.setItem("dg:v3:results", JSON.stringify({ x: result(1, "won", 3, { puzzleId: "time-warp@2027-01-02T03:04:05Z" }) }));
    expect(new ResultStore(kv).all()).toEqual([]);
  });

  it("round-trips game state", () => {
    const store = new ResultStore(new MemoryStore());
    expect(store.loadGameState("common-thread")).toBeNull();
    store.saveGameState("common-thread", { guesses: ["crane"] });
    expect(store.loadGameState("common-thread")).toEqual({ guesses: ["crane"] });
  });

  it("imports missing results without changing completed or unfinished puzzles", () => {
    const store = new ResultStore(new MemoryStore());
    store.record(result(3, "lost", 6));
    store.saveGameState("time-warp", { order: [1, 0] });
    const added = result(3, "won", 1, { gameId: "price-check" });
    const backup = [added, result(1, "won"), result(4, "won", 1, { gameId: "time-warp" })];
    expect(store.importMissing(backup)).toBe(1);
    expect(store.importMissing(backup)).toBe(0);
    expect(store.all()).toEqual([result(3, "lost", 6), added]);
    expect(store.status("time-warp")).toBe("in-progress");
  });

  it("reports per-puzzle status", () => {
    const store = new ResultStore(new MemoryStore());
    expect(store.status("common-thread")).toBe("unplayed");
    store.saveGameState("common-thread", { guesses: ["slate"] });
    expect(store.status("common-thread")).toBe("in-progress");
    store.record(result(1, "lost", 6));
    expect(store.status("common-thread")).toBe("lost");
  });

  it("places results on today's queue without losing legacy results or reassigning unowned boards", () => {
    const kv = new MemoryStore();
    kv.setItem("dg:v2:results", JSON.stringify({ 1: result(1, "won"), 3: null, 4: { gameId: 7 } }));
    kv.setItem("dg:v2:state:1", JSON.stringify({ guesses: ["fire"] }));
    kv.setItem("dg:v2:game:2", "price-check");
    kv.setItem("dg:v2:state:2", JSON.stringify({ picks: [1] }));
    kv.setItem("dg:v2:state:3", JSON.stringify({ unknown: true }));
    const store = new ResultStore(kv);
    const schedule = [
      { puzzleNumber: 1, slot: 1, puzzleId: "price-check" },
      { puzzleNumber: 3, slot: 2, puzzleId: "common-thread" },
    ];
    expect(store.forgetStale(schedule)).toEqual([result(3, "won", 4, { slot: 2 })]);
    expect(store.loadGameState("common-thread")).toEqual({ guesses: ["fire"] });
    expect(store.loadGameState("price-check")).toEqual({ picks: [1] });
    expect(store.status("time-warp")).toBe("unplayed");
    store.saveGameState("price-check", { picks: [2] });
    store.record(result(1, "lost", 1, { gameId: "price-check" }));
    const reloaded = new ResultStore(kv);
    expect(reloaded.loadGameState("price-check")).toEqual({ picks: [2] });
    expect(reloaded.get("common-thread")).toEqual(result(1, "won"));
    expect(reloaded.get("price-check")?.outcome).toBe("lost");
  });

  it("survives corrupt storage", () => {
    const kv = new MemoryStore();
    kv.setItem("dg:v2:results", "{not json");
    expect(new ResultStore(kv).all()).toEqual([]);
  });
});

describe("formatResultScore", () => {
  it("keeps a line in today's formats", () => {
    for (const line of [
      "Solved in 3/6",
      "4 links · par 3",
      "9/12 paw prints",
      "280/300 points",
      "87.3% accuracy",
      "92% on the beat",
      "Score 80",
      "In perfect order",
      "2 out of place",
    ]) {
      expect(formatResultScore(result(1, "won", 3, { scoreLabel: line, score: 80 }))).toBe(line);
    }
    expect(formatResultScore(result(1, "lost", 6, { scoreLabel: "Out of tries", score: 0 }))).toBe("Out of tries");
    expect(formatResultScore(result(1, "lost", 1, { maxTries: 1, scoreLabel: "11/28 points", score: 39 }))).toBe("11/28 points");
  });

  it("shows the score for a line an older game version wrote", () => {
    expect(formatResultScore(result(1, "won", 3, { scoreLabel: "3 links · shortest trail!", score: 100 }))).toBe("Score 100");
    expect(formatResultScore(result(1, "won", 1, { scoreLabel: "27/28 pairs in order", score: 96 }))).toBe("Score 96");
    expect(formatResultScore(result(1, "won", 3, { scoreLabel: "Got the cream · 3/6", score: 76 }))).toBe("Score 76");
    expect(formatResultScore(result(1, "won", 3, { scoreLabel: "3 shots · Purrfect!", score: 100 }))).toBe("Score 100");
    expect(formatResultScore(result(1, "lost", 1, { maxTries: 1, scoreLabel: "11/28 pairs", score: 39 }))).toBe("Score 39");
    expect(formatResultScore(result(1, "lost", 6, { scoreLabel: "Out of paws", score: 0 }))).toBe("Out of tries");
  });

  it("gives the oldest results, saved without a line, their tries", () => {
    expect(formatResultScore(result(1, "won", 2))).toBe("Solved in 2/6");
    expect(formatResultScore(result(1, "lost", 6))).toBe("Out of tries");
    expect(formatResultScore(result(1, "won", 2, { scoreLabel: "   " }))).toBe("Solved in 2/6");
  });
});

describe("normalizedScore", () => {
  it("returns explicit score when present", () => {
    expect(normalizedScore(result(1, "won", 3, { score: 92 }))).toBe(92);
    expect(normalizedScore(result(1, "lost", 1, { maxTries: 1, score: 45 }))).toBe(45);
    expect(normalizedScore(result(1, "won", 6, { score: 0 }))).toBe(0);
  });

  it("computes deterministic legacy fallbacks when score is omitted", () => {
    expect(normalizedScore(result(1, "lost", 6))).toBe(0);
    expect(normalizedScore(result(1, "won", 1, { maxTries: 1 }))).toBe(100);
    expect(normalizedScore(result(1, "won", 1, { maxTries: 6 }))).toBe(100);
    expect(normalizedScore(result(1, "won", 2, { maxTries: 6 }))).toBe(88);
    expect(normalizedScore(result(1, "won", 3, { maxTries: 6 }))).toBe(76);
    expect(normalizedScore(result(1, "won", 4, { maxTries: 6 }))).toBe(64);
    expect(normalizedScore(result(1, "won", 5, { maxTries: 6 }))).toBe(52);
    expect(normalizedScore(result(1, "won", 6, { maxTries: 6 }))).toBe(40);
  });
});

describe("scoreTier", () => {
  it("orders SCORE_TIERS from best to missed", () => {
    expect(SCORE_TIERS).toEqual(["purrfect", "great", "good", "cleared", "missed"]);
  });

  it("classifies losses as missed regardless of score or perfect flag", () => {
    expect(scoreTier(result(1, "lost", 6))).toBe("missed");
    expect(scoreTier(result(1, "lost", 1, { maxTries: 1, score: 55 }))).toBe("missed");
    expect(scoreTier(result(1, "lost", 1, { maxTries: 1, score: 100, perfect: true }))).toBe("missed");
  });

  it("classifies wins using perfect flag and score thresholds", () => {
    expect(scoreTier(result(1, "won", 3, { score: 85, perfect: true }))).toBe("purrfect");
    expect(scoreTier(result(1, "won", 3, { score: 100 }))).toBe("purrfect");
    expect(scoreTier(result(1, "won", 3, { score: 99 }))).toBe("great");
    expect(scoreTier(result(1, "won", 3, { score: 80 }))).toBe("great");
    expect(scoreTier(result(1, "won", 3, { score: 79 }))).toBe("good");
    expect(scoreTier(result(1, "won", 3, { score: 60 }))).toBe("good");
    expect(scoreTier(result(1, "won", 3, { score: 59 }))).toBe("cleared");
    expect(scoreTier(result(1, "won", 3, { score: 0 }))).toBe("cleared");
  });

  it("classifies legacy results using the fallback normalized score", () => {
    expect(scoreTier(result(1, "won", 1, { maxTries: 6 }))).toBe("purrfect");
    expect(scoreTier(result(1, "won", 2, { maxTries: 6 }))).toBe("great");
    expect(scoreTier(result(1, "won", 4, { maxTries: 6 }))).toBe("good");
    expect(scoreTier(result(1, "won", 6, { maxTries: 6 }))).toBe("cleared");
  });
});

/** All three puzzles of day `n`, with the given outcomes. */
function fullDay(n: number, outcomes: ("won" | "lost")[] = ["won", "won", "won"]): PuzzleResult[] {
  return outcomes.map((o, i) => result(n, o, 4, { slot: i + 1 }));
}

describe("computeStats", () => {
  it("is empty with no results", () => {
    expect(computeStats([], 10)).toEqual({
      played: 0,
      won: 0,
      winRate: 0,
      currentStreak: 0,
      maxStreak: 0,
      daysCompleted: 0,
      distribution: {},
      purrfects: 0,
      averageScore: 0,
      tiers: { purrfect: 0, great: 0, good: 0, cleared: 0, missed: 0 },
    });
  });

  it("counts the current streak through yesterday when today is unfinished", () => {
    const stats = computeStats([...fullDay(7), ...fullDay(8), ...fullDay(9), result(10, "won")], 10);
    expect(stats.currentStreak).toBe(3);
    expect(stats.maxStreak).toBe(3);
    expect(stats.daysCompleted).toBe(3);
  });

  it("counts a day once all three puzzles are finished, won or lost", () => {
    const stats = computeStats([...fullDay(9, ["lost", "lost", "won"]), ...fullDay(10, ["lost", "lost", "lost"])], 10);
    expect(stats.currentStreak).toBe(2);
  });

  it("breaks streaks on unfinished days and gaps", () => {
    const stats = computeStats(
      [
        ...fullDay(1),
        ...fullDay(2),
        ...fullDay(3),
        result(4, "won"),
        result(4, "won", 4, { slot: 2 }),
        ...fullDay(6),
        ...fullDay(7, ["won", "lost", "won"]),
      ],
      7,
    );
    expect(stats.currentStreak).toBe(2);
    expect(stats.maxStreak).toBe(3);
    expect(stats.played).toBe(17);
    expect(stats.winRate).toBe(94);
  });

  it("builds both legacy try distribution and cross-game score tiers", () => {
    const stats = computeStats(
      [
        result(1, "won", 3, { score: 100, perfect: true }),
        result(2, "won", 2, { score: 88 }),
        result(3, "won", 3, { score: 70 }),
        result(4, "won", 6, { score: 48 }),
        result(5, "lost", 6, { score: 30 }),
      ],
      5,
    );
    expect(stats.distribution).toEqual({ 2: 1, 3: 2, 6: 1 });
    expect(stats.tiers).toEqual({ purrfect: 1, great: 1, good: 1, cleared: 1, missed: 1 });
    expect(stats.purrfects).toBe(1);
    expect(stats.averageScore).toBe(67);
  });
});

describe("buildDayShareText", () => {
  it("combines the day's three puzzles into one card", () => {
    const entries = [
      { title: "Time Warp", result: result(4, "won", 1, { slot: 1, scoreLabel: "Score 78", shareBody: "🟪🟧" }) },
      { title: "Price Check", result: result(4, "lost", 5, { slot: 2, maxTries: 5 }) },
      { title: "One Under", result: result(4, "won", 2, { slot: 3, shareBody: "🐾🐾⛳" }) },
    ];
    expect(buildDayShareText({ siteName: "Purrhaps", puzzleNumber: 4, entries, url: "https://purrhaps.test/" })).toBe(
      [
        "Purrhaps #4 · 2/3 beaten",
        "",
        "1. Time Warp · Score 78",
        "🟪🟧",
        "",
        "2. Price Check · Out of tries",
        "",
        "3. One Under · Solved in 2/6",
        "🐾🐾⛳",
        "",
        "https://purrhaps.test/",
      ].join("\n"),
    );
  });
});
