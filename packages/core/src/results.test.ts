import { describe, expect, it } from "vitest";
import {
  buildShareText,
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
  it("keeps the first result for a puzzle", () => {
    const store = new ResultStore(new MemoryStore());
    store.record(result(1, "won", 3));
    store.record(result(1, "lost", 6));
    expect(store.get(1)?.outcome).toBe("won");
    expect(store.all()).toHaveLength(1);
  });

  it("round-trips game state", () => {
    const store = new ResultStore(new MemoryStore());
    expect(store.loadGameState(5)).toBeNull();
    store.saveGameState(5, { guesses: ["crane"] });
    expect(store.loadGameState(5)).toEqual({ guesses: ["crane"] });
  });

  it("reports per-puzzle status", () => {
    const store = new ResultStore(new MemoryStore());
    expect(store.status(1)).toBe("unplayed");
    store.saveGameState(1, { guesses: ["slate"] });
    expect(store.status(1)).toBe("in-progress");
    store.record(result(1, "lost", 6));
    expect(store.status(1)).toBe("lost");
  });

  it("forgets results and state another game left at a puzzle number", () => {
    const store = new ResultStore(new MemoryStore());
    store.record(result(1, "won"));
    store.saveGameState(1, { guesses: ["fire"] });
    store.saveGameState(2, { picks: [] });
    store.record(result(3, "lost"));

    store.forgetStale(1, "time-warp");
    store.forgetStale(2, "price-check");
    store.forgetStale(3, "common-thread");
    expect(store.status(1)).toBe("unplayed");
    expect(store.status(2)).toBe("unplayed");
    expect(store.status(3)).toBe("lost");

    // Once claimed, the owner's own progress is kept.
    store.saveGameState(2, { picks: ["a"] });
    store.forgetStale(2, "price-check");
    expect(store.status(2)).toBe("in-progress");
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

describe("computeStats", () => {
  it("is empty with no results", () => {
    expect(computeStats([], 10)).toEqual({
      played: 0,
      won: 0,
      winRate: 0,
      currentStreak: 0,
      maxStreak: 0,
      distribution: {},
      purrfects: 0,
      averageScore: 0,
      tiers: { purrfect: 0, great: 0, good: 0, cleared: 0, missed: 0 },
    });
  });

  it("counts the current streak through yesterday when today is unplayed", () => {
    const stats = computeStats([result(7, "won"), result(8, "won"), result(9, "won")], 10);
    expect(stats.currentStreak).toBe(3);
    expect(stats.maxStreak).toBe(3);
  });

  it("breaks streaks on losses and gaps", () => {
    const stats = computeStats(
      [result(1, "won"), result(2, "won"), result(3, "won"), result(4, "lost"), result(6, "won"), result(7, "won")],
      7,
    );
    expect(stats.currentStreak).toBe(2);
    expect(stats.maxStreak).toBe(3);
    expect(stats.played).toBe(6);
    expect(stats.winRate).toBe(83);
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

describe("buildShareText", () => {
  it("formats legacy wins and losses with the fallback score", () => {
    const won = { ...result(12, "won", 4), shareBody: "🟦🟨⬛" };
    expect(buildShareText({ siteName: "Daily", title: "Word Hunt", result: won, url: "https://x" })).toBe(
      "Daily #12 · Word Hunt · 4/6\n\n🟦🟨⬛\n\nhttps://x",
    );
    expect(buildShareText({ siteName: "Daily", title: "Word Hunt", result: result(12, "lost", 6) })).toBe(
      "Daily #12 · Word Hunt · X/6",
    );
  });

  it("uses scoreLabel instead of tries/maxTries when provided", () => {
    const res = result(4, "won", 1, {
      maxTries: 1,
      scoreLabel: "91.4% accuracy",
      score: 91,
      shareBody: "🐾🧾 🟪🟪🟪🟧🟪",
    });
    expect(buildShareText({ siteName: "Purrhaps", title: "Price Check", result: res, url: "https://purrhaps.test/" })).toBe(
      "Purrhaps #4 · Price Check · 91.4% accuracy\n\n🐾🧾 🟪🟪🟪🟧🟪\n\nhttps://purrhaps.test/",
    );
  });
});
