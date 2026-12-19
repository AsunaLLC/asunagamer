import { describe, expect, it } from "vitest";
import {
  convertQuantity,
  detectUnitPrefs,
  formatQuantity,
  IMPERIAL,
  METRIC,
  nameUnitIn,
  parseUnitPrefs,
  roundSensibly,
  systemOf,
  toCanonical,
  UK,
} from "./units";

describe("detectUnitPrefs", () => {
  it("picks imperial for the US, Liberia and Myanmar, the UK mix for Great Britain, metric elsewhere", () => {
    expect(detectUnitPrefs(["en-US", "en"])).toEqual(IMPERIAL);
    expect(detectUnitPrefs(["en-LR"])).toEqual(IMPERIAL);
    expect(detectUnitPrefs(["my-MM"])).toEqual(IMPERIAL);
    expect(detectUnitPrefs(["en-GB"])).toEqual(UK);
    expect(detectUnitPrefs(["fr-CA", "en-US"])).toEqual(METRIC);
    expect(detectUnitPrefs(["de-DE"])).toEqual(METRIC);
  });

  it("guesses the region of a bare language and skips tags it can't read", () => {
    expect(detectUnitPrefs(["en"])).toEqual(IMPERIAL);
    expect(detectUnitPrefs(["ja"])).toEqual(METRIC);
    expect(detectUnitPrefs(["not a tag", "en-GB"])).toEqual(UK);
    expect(detectUnitPrefs([])).toEqual(METRIC);
  });
});

describe("parseUnitPrefs and systemOf", () => {
  it("accepts only a full set of metric or imperial choices", () => {
    expect(parseUnitPrefs(UK)).toEqual(UK);
    expect(parseUnitPrefs({ ...UK, mass: "stone" })).toBeNull();
    expect(parseUnitPrefs({ length: "metric" })).toBeNull();
    expect(parseUnitPrefs("imperial")).toBeNull();
  });

  it("names a whole system, and nothing for a mix", () => {
    expect(systemOf(METRIC)).toBe("metric");
    expect(systemOf(IMPERIAL)).toBe("imperial");
    expect(systemOf(UK)).toBeNull();
  });
});

describe("formatQuantity", () => {
  it("rounds converted values to the fewest figures within 0.1%", () => {
    expect(formatQuantity(1000, "km", IMPERIAL)).toBe("621 mi");
    expect(formatQuantity(8849, "m", IMPERIAL)).toBe("29,030 ft");
    expect(formatQuantity(1280, "m", IMPERIAL)).toBe("4,200 ft");
    expect(formatQuantity(42.195, "km", IMPERIAL)).toBe("26.2 mi");
    expect(formatQuantity(37, "°C", IMPERIAL)).toBe("98.6 °F");
    expect(formatQuantity(454, "g", IMPERIAL)).toBe("1 lb");
    expect(formatQuantity(100, "g", IMPERIAL)).toBe("3.53 oz");
    expect(formatQuantity(1.893, "L", IMPERIAL)).toBe("0.5 gal");
    expect(formatQuantity(100, "km/h", IMPERIAL)).toBe("62.1 mph");
    expect(formatQuantity(9_985_000, "km²", IMPERIAL)).toBe("3,855,000 sq mi");
  });

  it("shows metric values as written, and the UK mix converts only distance and speed", () => {
    expect(formatQuantity(142_984, "km", METRIC)).toBe("142,984 km");
    expect(formatQuantity(42.195, "km", METRIC)).toBe("42.195 km");
    expect(formatQuantity(42.195, "km", UK)).toBe("26.2 mi");
    expect(formatQuantity(8849, "m", UK)).toBe("8,849 m");
    expect(formatQuantity(-40, "°C", IMPERIAL)).toBe("-40 °F");
  });

  it("passes counts and unknown units through", () => {
    expect(formatQuantity(206, "bones", IMPERIAL)).toBe("206 bones");
    expect(formatQuantity(1998, "", IMPERIAL)).toBe("1,998");
  });
});

describe("convertQuantity and toCanonical", () => {
  it("reports the unit shown and its rounding step", () => {
    expect(convertQuantity(8849, "m", IMPERIAL)).toEqual({ value: 29030, unit: "ft", name: "feet", converted: true, step: 10 });
    expect(convertQuantity(8849, "m", METRIC)).toEqual({ value: 8849, unit: "m", name: "metres", converted: false, step: 0 });
    expect(roundSensibly(0.50008)).toEqual({ value: 0.5, step: 0.1 });
  });

  it("turns a typed number back into canonical units", () => {
    expect(toCanonical(1, "km", IMPERIAL)).toBeCloseTo(1.609344, 9);
    expect(toCanonical(212, "°C", IMPERIAL)).toBeCloseTo(100, 9);
    expect(toCanonical(2, "g", IMPERIAL, 1000)).toBeCloseTo(907.18474, 6);
    expect(toCanonical(2, "g", IMPERIAL)).toBeCloseTo(56.69904625, 6);
    expect(toCanonical(5, "km", METRIC)).toBe(5);
  });
});

describe("nameUnitIn", () => {
  it("rewords {unit} and old 'in <unit>' phrasing, and leaves other text alone", () => {
    expect(nameUnitIn("How tall is Everest, in {unit}?", "m", IMPERIAL)).toBe("How tall is Everest, in feet?");
    expect(nameUnitIn("How long is a marathon, in kilometres?", "km", IMPERIAL)).toBe("How long is a marathon, in miles?");
    expect(nameUnitIn("How fast is light, in kilometres per second?", "km/s", METRIC)).toBe("How fast is light, in kilometres per second?");
    expect(nameUnitIn("How many metres are there in one mile?", "m", IMPERIAL)).toBeNull();
    expect(nameUnitIn("How many bones?", "bones", IMPERIAL)).toBeNull();
  });
});
