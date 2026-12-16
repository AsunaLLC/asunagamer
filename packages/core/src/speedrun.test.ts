import { describe, expect, it } from "vitest";
import { alignRun, entryStatus, parseSpeedrunRun, type SpeedrunRun, speedrunReport, speedrunTally } from "./speedrun";

const play = {
  levelId: "common-thread.0123abcd",
  levelName: "Warm-up",
  source: "fresh" as const,
  outcome: "won" as const,
  tries: 2,
  maxTries: 6,
  scoreLabel: "Pounced in 2/6",
  score: 85,
  tier: "great" as const,
  completedAt: "2026-12-16T18:05:00Z",
};

const run: SpeedrunRun = {
  schemaVersion: 1,
  id: "run-1",
  startedAt: "2026-12-16T18:00:00Z",
  updatedAt: "2026-12-16T18:20:00Z",
  order: ["common-thread", "fat-cat", "ricochet", "time-warp"],
  current: "ricochet",
  entries: {
    "common-thread": {
      gameId: "common-thread",
      gameVersion: "1.0.0",
      title: "Common Thread",
      plays: [play],
      feedback: { verdict: "keep", problems: [], updatedAt: "2026-12-16T18:06:00Z" },
    },
    "fat-cat": {
      gameId: "fat-cat",
      gameVersion: "0.3.0",
      title: "Fat | Cat",
      plays: [],
      skipped: true,
      feedback: { verdict: "cut", problems: ["not-fun", "too-long"], note: "Dragged on.\nNo payoff.", updatedAt: "2026-12-16T18:10:00Z" },
    },
    ricochet: { gameId: "ricochet", gameVersion: "2.0.0", title: "Ricochet", plays: [{ ...play, levelId: "ricochet.0000aaaa", levelName: "Daily #3", source: "daily", outcome: "lost", score: 0, tier: "missed", scoreLabel: undefined }] },
  },
};

describe("parseSpeedrunRun", () => {
  it("round-trips a valid run", () => {
    expect(parseSpeedrunRun(JSON.parse(JSON.stringify(run)))).toEqual(JSON.parse(JSON.stringify(run)));
  });

  it("rejects what isn't a run and drops malformed entries and plays", () => {
    expect(parseSpeedrunRun(null)).toBeNull();
    expect(parseSpeedrunRun({ ...run, schemaVersion: 2 })).toBeNull();
    expect(parseSpeedrunRun({ ...run, order: ["../x"] })).toBeNull();
    const parsed = parseSpeedrunRun({
      ...run,
      current: "nope",
      entries: {
        ...run.entries,
        "fat-cat": { ...run.entries["fat-cat"], gameId: "other" },
        ricochet: { ...run.entries.ricochet, plays: [{ ...play, score: 101 }, play, play] },
      },
    })!;
    expect(parsed.current).toBeUndefined();
    expect(parsed.entries["fat-cat"]).toBeUndefined();
    expect(parsed.entries.ricochet!.plays).toEqual([play]);
  });
});

describe("speedrun tallies and report", () => {
  it("counts every game: answered, played, skipped and not reached", () => {
    expect(speedrunTally(run)).toEqual({ games: 4, keep: 1, fix: 0, cut: 1, played: 2, skipped: 1, notReached: 1 });
    expect(["common-thread", "fat-cat", "ricochet", "time-warp"].map((id) => entryStatus(run.entries[id]))).toEqual([
      "keep",
      "cut",
      "played",
      "not-reached",
    ]);
  });

  it("puts flagged games first and lists every game with its level, score and feedback", () => {
    const report = speedrunReport(run);
    expect(report).toContain("4 games: 1 keep, 0 fix, 1 cut · 2 played, 1 skipped, 1 not reached");
    expect(report).toContain("### Fat | Cat (fat-cat 0.3.0): Cut\n\n- Problems: Not fun, Too long\n- Note: Dragged on. No payoff.\n- Skipped without finishing a level");
    expect(report).toContain("| 1 | Common Thread | Warm-up (fresh) | Great 85 · Pounced in 2/6 | Keep |");
    expect(report).toContain("| 2 | Fat \\| Cat | skipped | - | Cut: Not fun, Too long |");
    expect(report).toContain("| 3 | Ricochet | Daily #3 (daily, seen) | Knocked off 0 · X/6 | - |");
    expect(report).toContain("| 4 | time-warp | - | - | Not reached |");
    expect(report.indexOf("## Fix or cut")).toBeLessThan(report.indexOf("## All games"));
    expect(report).toContain("not finished");
  });

  it("says when nothing is flagged", () => {
    expect(speedrunReport({ ...run, entries: { "common-thread": run.entries["common-thread"]! } })).toContain("Nothing flagged");
  });
});

describe("alignRun", () => {
  const ref = (id: string, title = id.toUpperCase()) => ({ id, version: "9.0.0", title });

  it("follows the catalog's order, keeps the game on screen and gives every game an entry", () => {
    const aligned = alignRun(run, [ref("time-warp", "Time Warp"), ref("ricochet"), ref("new-game", "New Game")]);
    expect(aligned).toMatchObject({ order: ["time-warp", "ricochet", "new-game"], current: "ricochet" });
    expect(aligned.entries["new-game"]).toEqual({ gameId: "new-game", gameVersion: "9.0.0", title: "New Game", plays: [] });
    expect(aligned.entries.ricochet).toMatchObject({ gameVersion: "9.0.0", title: "RICOCHET", plays: run.entries.ricochet!.plays });
    expect(entryStatus(aligned.entries["new-game"])).toBe("not-reached");
    expect(speedrunReport(aligned)).toContain("| 1 | Time Warp | - | - | Not reached |");
  });

  it("moves to the first game when the one on screen left the catalog", () => {
    expect(alignRun(run, [ref("time-warp"), ref("new-game")]).current).toBe("time-warp");
  });
});
