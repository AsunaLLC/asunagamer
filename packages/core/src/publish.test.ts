import { describe, expect, it } from "vitest";
import { publishCutoff, publishedDays, publishTierOf } from "./publish";

const queue = Array.from({ length: 30 }, (_, i) => ({ puzzleNumber: i + 1 }));
const now = new Date("2026-12-20T20:00:00Z"); // Dec 20 Pacific = #5

describe("which days a build publishes", () => {
  it("publishes only through tomorrow on a production build", () => {
    const tier = publishTierOf(undefined);
    expect(tier).toBe("production");
    expect(publishedDays(queue, publishCutoff(tier, now)).map((d) => d.puzzleNumber)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("treats any site env other than staging as production", () => {
    expect(publishTierOf("")).toBe("production");
    expect(publishTierOf("prod")).toBe("production");
  });

  it("publishes every queued day on staging and for local checks", () => {
    expect(publishedDays(queue, publishCutoff(publishTierOf("staging"), now))).toHaveLength(30);
    expect(publishedDays(queue, publishCutoff("all", now))).toHaveLength(30);
  });
});
