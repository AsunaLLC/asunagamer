import { describe, expect, it } from "vitest";
import { buildShareText, computeStats, MemoryStore, type PuzzleResult, ResultStore } from "./results";

function result(n: number, outcome: "won" | "lost", tries = 4): PuzzleResult {
  return {
    puzzleNumber: n,
    gameId: "word-hunt",
    outcome,
    tries,
    maxTries: 6,
    shareBody: "",
    completedAt: "2026-12-01T00:00:00Z",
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

  it("survives corrupt storage", () => {
    const kv = new MemoryStore();
    kv.setItem("dg:v2:results", "{not json");
    expect(new ResultStore(kv).all()).toEqual([]);
  });
});

describe("computeStats", () => {
  it("is empty with no results", () => {
    expect(computeStats([], 10)).toMatchObject({ played: 0, winRate: 0, currentStreak: 0, maxStreak: 0 });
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

  it("builds the try distribution from wins", () => {
    const stats = computeStats([result(1, "won", 3), result(2, "won", 3), result(3, "lost", 6)], 3);
    expect(stats.distribution).toEqual({ 3: 2 });
  });
});

describe("buildShareText", () => {
  it("formats wins and losses", () => {
    const won = { ...result(12, "won", 4), shareBody: "🟦🟨⬛" };
    expect(buildShareText({ siteName: "Daily", title: "Word Hunt", result: won, url: "https://x" })).toBe(
      "Daily #12 · Word Hunt 4/6\n\n🟦🟨⬛\n\nhttps://x",
    );
    expect(buildShareText({ siteName: "Daily", title: "Word Hunt", result: result(12, "lost", 6) })).toBe(
      "Daily #12 · Word Hunt X/6",
    );
  });
});
