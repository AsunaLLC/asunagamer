import { findRepeats, type KeyedPuzzle } from "@purrhaps/core";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import { describe, expect, it } from "vitest";
import { IMPERIAL, METRIC } from "@purrhaps/sdk/units";
import { contentKeys, itemLabel, parsePuzzle } from "./content";
import { accuracy, band, meanAccuracy, CLOSE_ACCURACY, parsePrice, rounds, summarize } from "./logic";

const PUZZLE = parsePuzzle({
  market: "US city average · Dec 2024",
  source: "US Bureau of Labor Statistics, Average Price Data. Prices rounded to the nearest cent.",
  items: [
    { name: "Large eggs", unit: "1 dozen · Grade A", cents: 415 },
    { name: "Whole milk", unit: "1 US gallon · Fresh, fortified", cents: 410 },
    { name: "White bread", unit: "1 lb · Pan bread", cents: 191 },
    { name: "Ground coffee", unit: "1 lb · 100% roasted coffee", cents: 678 },
    { name: "Bananas", unit: "1 lb · Fresh", cents: 62 },
  ],
});

describe("pack sizes", () => {
  it("reads US sizes from older days as canonical grams and litres, shown in the player's units", () => {
    const [eggs, milk, bread] = PUZZLE.items;
    expect(eggs!.size).toBeUndefined();
    expect(itemLabel(eggs!, IMPERIAL)).toBe("1 dozen · Grade A");
    expect(milk!.size).toEqual({ value: 3.785, unit: "L" });
    expect(itemLabel(milk!, METRIC)).toBe("3.785 L · Fresh, fortified");
    expect(itemLabel(milk!, IMPERIAL)).toBe("1 gal · Fresh, fortified");
    expect(bread!.size).toEqual({ value: 454, unit: "g" });
    expect(itemLabel(bread!, METRIC)).toBe("454 g · Pan bread");
    expect(itemLabel(bread!, IMPERIAL)).toBe("1 lb · Pan bread");
  });

  it("takes canonical sizes, with or without a grade, and re-parses its own output", () => {
    const half = { name: "Ice cream", size: { value: 1.893, unit: "L" }, cents: 599 };
    const puzzle = parsePuzzle({ ...PUZZLE, items: [half, ...PUZZLE.items.slice(1)] });
    expect(itemLabel(puzzle.items[0]!, IMPERIAL)).toBe("0.5 gal");
    expect(parsePuzzle(puzzle)).toEqual(puzzle);
    expect(() => parsePuzzle({ ...PUZZLE, items: [{ ...half, size: { value: 2, unit: "lb" } }, ...PUZZLE.items.slice(1)] })).toThrow(/size/);
  });

  it("shows a small drink in millilitres as fluid ounces, not a fraction of a gallon", () => {
    const beer = { name: "Beer", size: { value: 473, unit: "mL" }, unit: "Any type", cents: 188 };
    const puzzle = parsePuzzle({ ...PUZZLE, items: [beer, ...PUZZLE.items.slice(1)] });
    expect(itemLabel(puzzle.items[0]!, METRIC)).toBe("473 mL · Any type");
    expect(itemLabel(puzzle.items[0]!, IMPERIAL)).toBe("16 fl oz · Any type");
  });
});

describe("parsePuzzle", () => {
  it("rejects baskets that aren't five distinct priced items with a source", () => {
    expect(() => parsePuzzle({ ...PUZZLE, items: PUZZLE.items.slice(1) })).toThrow(/exactly 5/);
    expect(() => parsePuzzle({ ...PUZZLE, source: "" })).toThrow(/source/);
    expect(() => parsePuzzle({ ...PUZZLE, items: [{ ...PUZZLE.items[0], cents: 4.15 }, ...PUZZLE.items.slice(1)] })).toThrow(/cents/);
    expect(() => parsePuzzle({ seed: 4 })).toThrow();
  });

  it("keys content by item, size and market", () => {
    expect(contentKeys(PUZZLE).options[0]).toBe("Large eggs (1 dozen · Grade A) · US city average · Dec 2024");
  });
});

it("scores relative errors symmetrically and floors each item before averaging", () => {
  expect(accuracy(75, 100)).toBe(accuracy(125, 100));
  expect(accuracy(250, 100)).toBe(0);
  expect(meanAccuracy([100, 250, 100], [100, 100, 150])).toBe(55.6);
  // The percentage error: 10% off scores 90.
  expect(accuracy(110, 100)).toBe(90);
  expect(accuracy(200, 100)).toBe(0);
  expect(meanAccuracy([62, 410], [62, 410])).toBe(100);
});

it("accepts decimal keypad input without silently rounding bad estimates", () => {
  expect(parsePrice(",95")).toBe(95);
  expect(parsePrice("1.2")).toBe(120);
  for (const s of ["", "0", "3.999", "-2", "1e2"]) expect(parsePrice(s)).toBeNull();
});

describe("summarize", () => {
  const prices = PUZZLE.items.map((i) => i.cents);

  it("wins on a good average instead of requiring exact prices", () => {
    const close = prices.map((p) => Math.round(p * 1.05));
    const result = summarize(close, prices);
    expect(result.outcome).toBe("won");
    expect(result.perfect).toBe(false);
    expect(result.score).toBeGreaterThanOrEqual(88);
    expect(result.scoreLabel).toMatch(/^9[45]\.\d% accuracy$/);
  });

  it("clears above the 48% chance line, and 80% is Good", () => {
    const at = (factor: number) => summarize(prices.map(() => 1000 * factor), prices.map(() => 1000));
    expect(at(0.8)).toMatchObject({ outcome: "won", score: 60, perfect: false, scoreLabel: "80.0% accuracy" });
    expect(at(0.799)).toMatchObject({ outcome: "won", score: 59, scoreLabel: "79.9% accuracy" });
    expect(at(0.482)).toMatchObject({ outcome: "won", score: 1, scoreLabel: "48.2% accuracy" });
    expect(at(0.48)).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "48.0% accuracy" });
    expect(at(0)).toMatchObject({ outcome: "lost", score: 0, tries: rounds });
  });

  it("is purrfect only when the average rounds to 100%", () => {
    expect(summarize(prices, prices)).toMatchObject({ perfect: true, score: 100, scoreLabel: "100.0% accuracy" });
    const offByAFew = summarize([1000, 1000, 1000, 1000, 1010], [1000, 1000, 1000, 1000, 1000]);
    expect(offByAFew).toMatchObject({ perfect: true, mean: 99.8 });
    expect(summarize([1000, 1000, 1000, 1000, 1040], [1000, 1000, 1000, 1000, 1000]).perfect).toBe(false);
  });

  it("shares one mark per item by accuracy band, with no prices", () => {
    const { shareBody } = summarize([100, 96, 85, 50, 300], [100, 100, 100, 100, 100]);
    const { hit, near, miss } = SHARE_EMOJI;
    expect(shareBody).toBe(`${PAW} ${hit}${hit}${near}${miss}${miss}`);
    expect(shareBody).not.toMatch(/[\d$]/);
    expect([band(90), band(89.9), band(80), band(79.9)]).toEqual(["spot", "close", "close", "off"]);
  });
});

describe("levels", () => {
  const files = import.meta.glob<{ game: string; levels: { id: string; name: string; puzzle: unknown }[] }>(
    "../../../content/levels/price-check.json", { eager: true, import: "default" },
  );
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>(
    "../../../content/daily/*.json", { eager: true, import: "default" },
  );
  const file = Object.values(files)[0]!;
  const levels = file.levels.map((l) => [`${l.id} (${l.name})`, l.puzzle] as const);

  it("are twelve Price Check levels with stable ids l1 to l12, the approachable l1 first", () => {
    expect(file.game).toBe("price-check");
    expect(file.levels.map((l) => l.id).sort()).toEqual(Array.from({ length: 12 }, (_, i) => `l${i + 1}`).sort());
    expect(file.levels[0]!.id).toBe("l1");
    expect(new Set(file.levels.map((l) => l.name)).size).toBe(12);
  });
  it.each(levels)("%s cites a BLS U.S. city average month that matches its market", (_, puzzle) => {
    const { market, source } = parsePuzzle(puzzle);
    const [, month, year] = /^US city average · (\w{3}) (\d{4})$/.exec(market) ?? [];
    expect(month).toBeDefined();
    expect(source).toMatch(new RegExp(`^US Bureau of Labor Statistics, Average Price Data, U\\.S\\. city average, ${month}\\w* ${year}\\.`));
  });
  it.each(levels)("%s is a valid puzzle", (_, puzzle) => expect(() => parsePuzzle(puzzle)).not.toThrow());
  it("repeat nothing already queued, or each other, so any level can become a real day", () => {
    const queued = Object.values(days).flatMap((d) => d.puzzles).filter((p) => p.game === "price-check");
    const keyed: KeyedPuzzle[] = [...queued.map((p) => p.puzzle), ...levels.map(([, p]) => p)]
      .map((p, i) => ({ puzzleNumber: i + 1, slot: 1, game: "price-check", keys: contentKeys(parsePuzzle(p)) }));
    expect(findRepeats(keyed)).toEqual([]);
  });
});

it("the how-to-play demo run clearly passes and shows every band", async () => {
  const { RUN } = await import("./demo");
  const { outcome, mean } = summarize(RUN.guesses, RUN.prices);
  expect(outcome).toBe("won");
  expect(mean).toBeGreaterThanOrEqual(CLOSE_ACCURACY + 5);
  expect(new Set(RUN.guesses.map((g, i) => band(accuracy(g, RUN.prices[i]!))))).toEqual(new Set(["spot", "close", "off"]));
});
