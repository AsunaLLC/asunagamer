import { describe, expect, it } from "vitest";
import { type LineKind, MOODS, mascotSvg, pickLine, watchReaction } from "./index";

const KINDS: LineKind[] = ["dare", "resume", "won", "lost", "napping", "error", "watch", "lowLives", "lastLife"];

describe("pickLine", () => {
  it("is stable for a seed", () => {
    expect(pickLine("won", 7)).toBe(pickLine("won", 7));
  });

  it("always returns a line", () => {
    for (const kind of KINDS) {
      for (const n of [0, 1, 2, 3, 4, 5, 99, -3, 2.5]) expect(pickLine(kind, n)).not.toBe("");
    }
  });
});

describe("watchReaction", () => {
  it("is smug with lives to spare", () => {
    expect(watchReaction(1, 6, 1)).toEqual({ mood: "smug", line: pickLine("watch", 2) });
  });

  it("gloats when lives run low", () => {
    expect(watchReaction(4, 6, 1)).toEqual({ mood: "lost", line: pickLine("lowLives", 5) });
    expect(watchReaction(5, 6, 1)).toEqual({ mood: "lost", line: pickLine("lastLife", 6) });
  });

  it("stays quiet when the game is over or tries are bogus", () => {
    for (const tries of [6, 7, 0, -1, 1.5, Number.NaN]) expect(watchReaction(tries, 6, 1)).toBeNull();
  });
});

describe("mascotSvg", () => {
  it("draws every mood as a distinct decorative svg", () => {
    for (const mood of MOODS) {
      const svg = mascotSvg(mood);
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain('aria-hidden="true"');
    }
    expect(new Set(MOODS.map(mascotSvg)).size).toBe(MOODS.length);
  });
});
