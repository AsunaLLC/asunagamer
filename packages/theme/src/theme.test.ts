import { describe, expect, it } from "vitest";
import { MOODS, mascotSvg, pickLine } from "./index";

describe("pickLine", () => {
  it("is stable for a puzzle number", () => {
    expect(pickLine("won", 7)).toBe(pickLine("won", 7));
  });

  it("always returns a line", () => {
    for (const n of [0, 1, 2, 3, 4, 5, 99, -3]) {
      expect(pickLine("won", n)).not.toBe("");
      expect(pickLine("lost", n)).not.toBe("");
    }
  });
});

describe("mascotSvg", () => {
  it("draws every mood as a decorative svg", () => {
    for (const mood of MOODS) {
      const svg = mascotSvg(mood);
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain('aria-hidden="true"');
    }
    expect(new Set(MOODS.map(mascotSvg)).size).toBe(MOODS.length);
  });
});
