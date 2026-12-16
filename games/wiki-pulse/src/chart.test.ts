import { describe, expect, it } from "vitest";
import { type Box, formatViews, seriesPaths, weekAt, xOfWeek, yearTicks } from "./chart";
import { formatDate, formatMonth, isIsoDate } from "./dates";

const box: Box = { width: 110, height: 60, left: 5, right: 5, top: 10, bottom: 10 };

describe("chart geometry", () => {
  it("draws runs of data, closes them for the fill and reports gaps", () => {
    const paths = seriesPaths([null, null, 0, 10, 5, null, 10], 10, box);
    expect(paths.gaps).toEqual([
      [5, 33.6],
      [76.4, 90.7],
    ]);
    expect(paths.line).toBe("M40.7 50L55 10L69.3 30M97.9 10");
    expect(paths.area).toBe("M40.7 50L40.7 50L55 10L69.3 30L69.3 50ZM97.9 50L97.9 10L97.9 50Z");
  });

  it("clips values above the zoomed max", () => {
    expect(seriesPaths([100, 0], 10, box).line).toBe("M30 10L80 50");
  });

  it("maps x back to the week under it", () => {
    expect(weekAt(xOfWeek(3, 7, box), 7, box)).toBe(3);
    expect(weekAt(-50, 7, box)).toBe(0);
    expect(weekAt(500, 7, box)).toBe(6);
  });

  it("labels each mostly-covered year", () => {
    const ticks = yearTicks({ start: "2019-12-30", weeks: 313 }, { ...box, width: 330, left: 0, right: 0 });
    expect(ticks.map((t) => t.label)).toEqual(["2020", "2021", "2022", "2023", "2024", "2025"]);
  });
});

describe("formatting", () => {
  it.each([
    [940, "940"],
    [7_240, "7.2K"],
    [254_174, "254K"],
    [999_700, "1M"],
    [8_784_586, "8.8M"],
  ])("formats %i as %s", (n, text) => {
    expect(formatViews(n)).toBe(text);
  });

  it("formats and validates dates", () => {
    expect(formatDate("2022-09-08")).toBe("8 Sep 2022");
    expect(formatMonth("2023-10-29")).toBe("Oct 2023");
    expect(isIsoDate("2024-02-29")).toBe(true);
    expect(isIsoDate("2023-02-29")).toBe(false);
    expect(isIsoDate("2023-2-1")).toBe(false);
  });
});
