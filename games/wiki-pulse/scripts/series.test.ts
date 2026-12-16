import { describe, expect, it } from "vitest";
import { busiestDay, weeklyAverages } from "./series";

describe("series helpers", () => {
  it("averages each week over the days that have data, null when none do", () => {
    const daily = new Map<string, number>([
      ["2020-01-01", 10],
      ["2020-01-02", 20],
      ["2020-01-09", 7],
    ]);
    expect(weeklyAverages(daily, "2020-01-01", 3)).toEqual([15, 7, null]);
  });

  it("finds the busiest day inside the window", () => {
    const daily = new Map<string, number>([
      ["2019-12-31", 999],
      ["2020-01-03", 50],
      ["2020-01-02", 50],
      ["2020-01-01", 5],
    ]);
    expect(busiestDay(daily, "2020-01-01", "2020-01-31")).toEqual({ date: "2020-01-02", views: 50 });
    expect(busiestDay(new Map(), "2020-01-01", "2020-01-31")).toBeNull();
  });
});
