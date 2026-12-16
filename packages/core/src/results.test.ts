import { describe, expect, it } from "vitest";
import {
  buildDayShareText,
  computeStats,
  formatResultScore,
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
  it("keeps the first result for each puzzle of a day", () => {
    const store = new ResultStore(new MemoryStore());
    store.record(result(1, "won", 3));
    store.record(result(1, "lost", 6));
    store.record(result(1, "lost", 6, { slot: 2 }));
    expect(store.get(1, 1)?.outcome).toBe("won");
    expect(store.get(1, 2)?.outcome).toBe("lost");
    expect(store.get(1, 3)).toBeNull();
    expect(store.day(1).map((r) => r?.outcome ?? null)).toEqual(["won", "lost", null]);
    expect(store.all()).toHaveLength(2);
  });

  it("keeps slot 1 on the keys used before days had three puzzles", () => {
    const kv = new MemoryStore();
    kv.setItem("dg:v2:results", JSON.stringify({ 4: result(4, "won") }));
    kv.setItem("dg:v2:state:5", JSON.stringify({ picks: ["a"] }));
    const store = new ResultStore(kv);
    expect(store.get(4, 1)?.outcome).toBe("won");
    expect(store.status(5, 1)).toBe("in-progress");
    store.saveGameState(5, 2, { picks: [] });
    expect(kv.getItem("dg:v2:state:5.2")).toBe('{"picks":[]}');
  });

  it("round-trips game state per slot", () => {
    const store = new ResultStore(new MemoryStore());
    expect(store.loadGameState(5, 1)).toBeNull();
    store.saveGameState(5, 3, { guesses: ["crane"] });
    expect(store.loadGameState(5, 3)).toEqual({ guesses: ["crane"] });
    expect(store.loadGameState(5, 1)).toBeNull();
  });

  it("reports per-puzzle status", () => {
    const store = new ResultStore(new MemoryStore());
    expect(store.status(1, 2)).toBe("unplayed");
    store.saveGameState(1, 2, { guesses: ["slate"] });
    expect(store.status(1, 2)).toBe("in-progress");
    store.record(result(1, "lost", 6, { slot: 2 }));
    expect(store.status(1, 2)).toBe("lost");
  });

  it("forgets results and state another game left in a slot", () => {
    const store = new ResultStore(new MemoryStore());
    store.record(result(1, "won"));
    store.saveGameState(1, 1, { guesses: ["fire"] });
    store.saveGameState(2, 2, { picks: [] });
    store.record(result(3, "lost", 4, { slot: 3 }));

    store.forgetStale(1, 1, "time-warp");
    store.forgetStale(2, 2, "price-check");
    store.forgetStale(3, 3, "common-thread");
    expect(store.status(1, 1)).toBe("unplayed");
    expect(store.status(2, 2)).toBe("unplayed");
    expect(store.status(3, 3)).toBe("lost");

    // Once claimed, the owner's own progress is kept.
    store.saveGameState(2, 2, { picks: ["a"] });
    store.forgetStale(2, 2, "price-check");
    expect(store.status(2, 2)).toBe("in-progress");
  });

  it("survives corrupt storage", () => {
    const kv = new MemoryStore();
    kv.setItem("dg:v2:results", "{not json");
    expect(new ResultStore(kv).all()).toEqual([]);
  });
});

describe("formatResultScore", () => {
  it("uses scoreLabel when present and falls back to tries/maxTries", () => {
    expect(formatResultScore(result(1, "won", 3, { scoreLabel: "3 shots · Purrfect!" }))).toBe("3 shots · Purrfect!");
    expect(formatResultScore(result(1, "lost", 1, { maxTries: 1, scoreLabel: "11/28 pairs" }))).toBe("11/28 pairs");
    expect(formatResultScore(result(1, "won", 2))).toBe("2/6");
    expect(formatResultScore(result(1, "lost", 6))).toBe("X/6");
    expect(formatResultScore(result(1, "won", 2, { scoreLabel: "   " }))).toBe("2/6");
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
      { title: "Time Warp", result: result(4, "won", 1, { slot: 1, scoreLabel: "22/28 pairs", shareBody: "🟪🟧" }) },
      { title: "Price Check", result: result(4, "lost", 5, { slot: 2, maxTries: 5 }) },
      { title: "One Under", result: result(4, "won", 2, { slot: 3, shareBody: "🐾🐾⛳" }) },
    ];
    expect(buildDayShareText({ siteName: "Purrhaps", puzzleNumber: 4, entries, url: "https://purrhaps.test/" })).toBe(
      [
        "Purrhaps #4 · 2/3 beaten",
        "",
        "1. Time Warp · 22/28 pairs",
        "🟪🟧",
        "",
        "2. Price Check · X/5",
        "",
        "3. One Under · 2/6",
        "🐾🐾⛳",
        "",
        "https://purrhaps.test/",
      ].join("\n"),
    );
  });
});
