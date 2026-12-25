import { PROGRESS_RESET_AT } from "./day";
import { describe, expect, it } from "vitest";
import { MemoryStore, type PuzzleResult, ResultStore } from "./results";
import { finishedBefore, parsePuzzleResult, planSync, sinceProgressReset } from "./sync";

function result(n: number, gameId: string, completedAt: string, extras: Partial<PuzzleResult> = {}): PuzzleResult {
  return { puzzleNumber: n, gameId, outcome: "won", tries: 3, maxTries: 6, shareBody: "", completedAt, ...extras };
}

const EARLY = "2026-12-16T09:00:00.000Z";
const LATE = "2026-12-16T18:00:00.000Z";
const RETURN = "time-warp@2027-01-02T00:00:00Z";

describe("parsePuzzleResult", () => {
  it("accepts a well-formed result and keeps optional fields", () => {
    const r = result(2, "time-warp", EARLY, {
      slot: 2,
      puzzleId: RETURN,
      gameTitle: "Time Warp",
      score: 80,
      scoreLabel: "Nine lives",
      perfect: false,
    });
    expect(parsePuzzleResult(r)).toEqual(r);
  });

  it("treats database nulls as absent", () => {
    const row = { ...result(1, "a", EARLY), slot: null, puzzleId: null, gameTitle: null, score: null, scoreLabel: null, perfect: null };
    expect(parsePuzzleResult(row)).toEqual(result(1, "a", EARLY));
  });

  it.each([
    ["not an object", "nope"],
    ["bad game id", result(1, "Not A Slug", EARLY)],
    ["bad outcome", { ...result(1, "a", EARLY), outcome: "draw" }],
    ["tries above max", { ...result(1, "a", EARLY), tries: 7 }],
    ["score out of range", { ...result(1, "a", EARLY), score: 101 }],
    ["bad date", result(1, "a", "yesterday")],
    ["slot out of range", result(1, "a", EARLY, { slot: 4 })],
    ["puzzle id of another game", result(1, "a", EARLY, { puzzleId: RETURN })],
  ])("rejects %s", (_label, input) => {
    expect(parsePuzzleResult(input)).toBeNull();
  });
});

describe("finishedBefore", () => {
  it("compares by time, not by how the time is written", () => {
    expect(finishedBefore(result(1, "a", "2026-12-16T09:00:00+00:00"), result(1, "a", "2026-12-16T09:00:00.500Z"))).toBe(true);
    expect(finishedBefore(result(1, "a", EARLY), result(1, "a", "2026-12-16T09:00:00+00:00"))).toBe(false);
  });
});

describe("planSync", () => {
  it("unions both sides and uploads only what the account lacks", () => {
    const local = [result(1, "a", EARLY)];
    const remote = [result(2, "b", EARLY)];
    const plan = planSync(local, remote);
    expect(plan.merged.map((r) => r.gameId).sort()).toEqual(["a", "b"]);
    expect(plan.upload).toEqual(local);
  });

  it("keeps the earliest finish for a puzzle played on two devices", () => {
    const plan = planSync([result(1, "a", LATE, { outcome: "lost" })], [result(1, "a", EARLY)]);
    expect(plan.merged).toEqual([result(1, "a", EARLY)]);
    expect(plan.upload).toEqual([]);

    const reverse = planSync([result(1, "a", EARLY)], [result(1, "a", LATE, { outcome: "lost" })]);
    expect(reverse.merged).toEqual([result(1, "a", EARLY)]);
    expect(reverse.upload).toEqual([result(1, "a", EARLY)]);
  });

  it("treats a returning game's new puzzle as a separate result", () => {
    const plan = planSync([result(9, "a", LATE, { puzzleId: "a@2027-01-02T00:00:00Z" })], [result(1, "a", EARLY)]);
    expect(plan.merged).toHaveLength(2);
    expect(plan.upload).toHaveLength(1);
  });
});

describe("ResultStore account helpers", () => {
  it("mergeEarliest keeps the earliest finish and lands over an unfinished board", () => {
    const store = new ResultStore(new MemoryStore());
    store.record(result(1, "a", LATE, { outcome: "lost" }));
    store.record(result(2, "c", EARLY));
    store.saveGameState("b", { board: "half" });

    const changed = store.mergeEarliest([result(1, "a", EARLY), result(2, "c", LATE, { outcome: "lost" }), result(3, "b", EARLY)]);

    expect(changed).toBe(2);
    expect(store.get("a")?.completedAt).toBe(EARLY);
    expect(store.get("c")?.outcome).toBe("won");
    expect(store.get("b")?.outcome).toBe("won");
  });

  it("clearResults removes results, their boards and legacy results", () => {
    const kv = new MemoryStore();
    kv.setItem("dg:v2:results", JSON.stringify({ 5: result(5, "old", EARLY) }));
    const store = new ResultStore(kv);
    store.record(result(1, "a", EARLY));
    store.saveGameState("a", { board: 1 });
    store.clearResults();
    expect(store.all()).toEqual([]);
    expect(store.loadGameState("a")).toBeNull();
  });
});

describe("sinceProgressReset", () => {
  it("drops results finished before the pre-launch reset, keeps later ones", () => {
    const at = Date.parse(PROGRESS_RESET_AT);
    expect(sinceProgressReset({ completedAt: new Date(at - 1).toISOString() })).toBe(false);
    expect(sinceProgressReset({ completedAt: new Date(at).toISOString() })).toBe(true);
  });
});
