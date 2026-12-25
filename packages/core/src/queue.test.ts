import { describe, expect, it } from "vitest";
import { dayFileName, FIRST_PUZZLES, parseQueuedDay, type QueuedDay, QueueError, scheduleDays } from "./queue";

const day = {
  queued: "2026-12-16T10:05:00Z",
  note: "Three traps today.",
  puzzles: [
    { game: "time-warp", puzzle: { entries: [] } },
    { game: "fat-cat", tagline: "How far away is the Moon?", puzzle: { answer: 1 } },
    { game: "one-under", puzzle: {} },
  ],
};
const name = "2026-12-16T10-05-00Z.json";

describe("dayFileName", () => {
  it("is the queued time with colons replaced", () => {
    expect(dayFileName("2026-12-16T10:05:00Z")).toBe(name);
  });
});

describe("parseQueuedDay", () => {
  it("accepts a valid day file", () => {
    expect(parseQueuedDay(day, name)).toEqual(day);
    const { note: _, ...noNote } = day;
    expect(parseQueuedDay(noNote, name)).toEqual(noNote);
  });

  const slots = day.puzzles;
  it.each([
    ["a file not named after its queued time", day, "time-warp.json", /must be named 2026-12-16T10-05-00Z\.json/],
    ["a missing timestamp", { puzzles: slots }, name, /queued/],
    ["a local timestamp", { ...day, queued: "2026-12-16T10:05:00" }, name, /queued/],
    ["an impossible timestamp", { ...day, queued: "2026-13-40T10:05:00Z" }, "2026-13-40T10-05-00Z.json", /queued/],
    ["two puzzles", { ...day, puzzles: slots.slice(0, 2) }, name, /exactly 3/],
    ["four puzzles", { ...day, puzzles: [...slots, { game: "ranked", puzzle: {} }] }, name, /exactly 3/],
    ["a game twice", { ...day, puzzles: [slots[0], slots[1], slots[0]] }, name, /appears twice/],
    ["a missing puzzle payload", { ...day, puzzles: [slots[0], slots[1], { game: "ranked" }] }, name, /puzzle 3: missing "puzzle"/],
    ["a bad game id", { ...day, puzzles: [slots[0], slots[1], { game: "Ranked!", puzzle: {} }] }, name, /game id/],
    ["a hand-picked day", { ...day, puzzleNumber: 2 }, name, /unexpected field/],
    ["a long note", { ...day, note: "x".repeat(141) }, name, /note/],
    ["a long tagline", { ...day, puzzles: [{ ...slots[0], tagline: "x".repeat(141) }, slots[1], slots[2]] }, name, /tagline/],
  ])("rejects %s", (_, json, file, message) => {
    expect(() => parseQueuedDay(json, file)).toThrow(QueueError);
    expect(() => parseQueuedDay(json, file)).toThrow(message);
  });
});

describe("scheduleDays", () => {
  const a = { queued: "2026-12-16T09:00:00Z", puzzles: [] };
  const b = { queued: "2026-12-16T10:00:00Z", puzzles: [] };
  const c = { queued: "2026-12-17T08:00:00Z", puzzles: [] };

  it("numbers days from #1 by queued time", () => {
    expect(scheduleDays([c, a, b]).map((d) => [d.puzzleNumber, d.queued])).toEqual([
      [1, a.queued],
      [2, b.queued],
      [3, c.queued],
    ]);
  });

  it("rejects two days queued at the same time", () => {
    expect(() => scheduleDays([a, { ...a }])).toThrow(/two days/);
  });

  it("gives a game's first puzzle its game id and a returning game's puzzles the day's queued time", () => {
    const slot = (game: string) => ({ game, puzzle: {} });
    const later = { queued: "2026-12-18T08:00:00Z", puzzles: [slot("new-a"), slot("new-b"), slot("new-c")] };
    const first = { queued: "2026-12-16T09:00:00Z", puzzles: [slot("new-d"), slot("new-a"), slot("new-e")] };
    expect(scheduleDays([later, first]).map((d) => d.puzzles.map((p) => p.puzzleId))).toEqual([
      ["new-d", "new-a", "new-e"],
      ["new-a@2026-12-18T08:00:00Z", "new-b", "new-c"],
    ]);
  });

  it("places a day by its order, and moving or removing days never changes a puzzle's id", () => {
    const slot = (game: string) => ({ game, puzzle: {} });
    const launch = { queued: FIRST_PUZZLES.ranked!, puzzles: [slot("ranked"), slot("new-a"), slot("new-b")] };
    const later = { queued: "2026-12-30T08:00:00Z", puzzles: [slot("ranked"), slot("new-a"), slot("new-c")] };
    const ids = (days: QueuedDay[]) => Object.fromEntries(scheduleDays(days).flatMap((d) => d.puzzles.map((p) => [`${p.game} ${d.queued}`, p.puzzleId])));
    const before = ids([launch, later]);
    const moved = scheduleDays([launch, { ...later, order: "2026-12-01T00:00:00Z" }]);
    expect(moved.map((d) => d.queued)).toEqual([later.queued, launch.queued]);
    expect(ids([launch, { ...later, order: "2026-12-01T00:00:00Z" }])).toEqual(before);
    // The launch-day ranked puzzle keeps the bare id; without it, the later one still doesn't take it.
    expect(before[`ranked ${launch.queued}`]).toBe("ranked");
    expect(ids([later])[`ranked ${later.queued}`]).toBe(`ranked@${later.queued}`);
    expect(ids([later])[`new-a ${later.queued}`]).toBe("new-a");
  });

  it("rejects two days placed at the same time", () => {
    expect(() => scheduleDays([a, { ...b, order: a.queued }])).toThrow(/placed/);
  });
});
