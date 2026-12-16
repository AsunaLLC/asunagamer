import { describe, expect, it } from "vitest";
import { parseQueuedPuzzle, QueueError, scheduleQueue } from "./queue";

const file = { game: "time-warp", queued: "2026-12-16T10:05:00Z", puzzle: { seed: 3 } };

describe("parseQueuedPuzzle", () => {
  it("accepts a valid puzzle file", () => {
    expect(parseQueuedPuzzle(file, "time-warp")).toEqual(file);
    expect(parseQueuedPuzzle({ ...file, queued: "2026-12-16T10:05:00.250Z" }, "time-warp").queued).toBe(
      "2026-12-16T10:05:00.250Z",
    );
  });

  it.each([
    ["an old hand-numbered file", file, "15", /named after their game/],
    ["a mismatched game", file, "fat-cat", /must be "fat-cat"/],
    ["a missing timestamp", { game: "time-warp", puzzle: {} }, "time-warp", /queued/],
    ["a local timestamp", { ...file, queued: "2026-12-16T10:05:00" }, "time-warp", /queued/],
    ["an impossible timestamp", { ...file, queued: "2026-13-40T10:05:00Z" }, "time-warp", /queued/],
    ["a missing puzzle", { game: "time-warp", queued: file.queued }, "time-warp", /puzzle/],
    ["a hand-picked day", { ...file, puzzleNumber: 2 }, "time-warp", /unexpected field/],
  ])("rejects %s", (_, json, id, message) => {
    expect(() => parseQueuedPuzzle(json, id)).toThrow(QueueError);
    expect(() => parseQueuedPuzzle(json, id)).toThrow(message);
  });
});

describe("scheduleQueue", () => {
  const a = { game: "b-game", queued: "2026-12-16T09:00:00Z", puzzle: 1 };
  const b = { game: "a-game", queued: "2026-12-16T10:00:00Z", puzzle: 2 };
  const c = { game: "c-game", queued: "2026-12-16T10:00:00Z", puzzle: 3 };

  it("numbers the queue from #1 by timestamp, then game id", () => {
    expect(scheduleQueue([c, b, a]).map((d) => [d.puzzleNumber, d.game])).toEqual([
      [1, "b-game"],
      [2, "a-game"],
      [3, "c-game"],
    ]);
  });

  it("appends newer games and closes gaps when a game is removed", () => {
    const later = { game: "a-new-game", queued: "2026-12-17T00:00:00Z", puzzle: 4 };
    expect(scheduleQueue([a, b, c, later]).at(-1)).toMatchObject({ game: "a-new-game", puzzleNumber: 4 });
    expect(scheduleQueue([b, c]).map((d) => d.puzzleNumber)).toEqual([1, 2]);
  });

  it("rejects a game queued twice", () => {
    expect(() => scheduleQueue([a, { ...a, queued: b.queued }])).toThrow(/queued twice/);
  });
});
