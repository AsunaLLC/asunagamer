import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import { describe, expect, it } from "vitest";
import { accuracy, band, basket, meanAccuracy, parsePrice, rounds, summarize } from "./logic";

it("scores relative errors symmetrically and floors each item before averaging", () => {
  expect(accuracy(75, 100)).toBe(accuracy(125, 100));
  expect(accuracy(250, 100)).toBe(0);
  expect(meanAccuracy([100, 250, 100], [100, 100, 150])).toBe(55.6);
  expect(meanAccuracy([62, 410], [62, 410])).toBe(100);
});

it("accepts decimal keypad input without silently rounding bad estimates", () => {
  expect(parsePrice(",95")).toBe(95);
  expect(parsePrice("1.2")).toBe(120);
  for (const s of ["", "0", "3.999", "-2", "1e2"]) expect(parsePrice(s)).toBeNull();
});

describe("summarize", () => {
  const prices = basket(4).map((i) => i.cents);

  it("wins on a good average instead of requiring exact prices", () => {
    const close = prices.map((p) => Math.round(p * 1.05));
    const result = summarize(close, prices);
    expect(result.outcome).toBe("won");
    expect(result.perfect).toBe(false);
    expect(result.score).toBe(95);
    expect(result.scoreLabel).toMatch(/^9[45]\.\d% accuracy$/);
  });

  it("passes at a 60% average and loses just below it, still reporting the earned score", () => {
    const at = (factor: number) => summarize(prices.map(() => 1000 * factor), prices.map(() => 1000));
    expect(at(0.6)).toMatchObject({ outcome: "won", score: 60, perfect: false, scoreLabel: "60.0% accuracy" });
    expect(at(0.599)).toMatchObject({ outcome: "lost", score: 60, perfect: false, scoreLabel: "59.9% accuracy" });
    expect(at(0)).toMatchObject({ outcome: "lost", score: 0, tries: rounds });
  });

  it("is purrfect only when the average rounds to 100%", () => {
    expect(summarize(prices, prices)).toMatchObject({ perfect: true, score: 100, scoreLabel: "100.0% accuracy" });
    const offByAFew = summarize([1000, 1000, 1000, 1000, 1010], [1000, 1000, 1000, 1000, 1000]);
    expect(offByAFew).toMatchObject({ perfect: true, mean: 99.8 });
    expect(summarize([1000, 1000, 1000, 1000, 1030], [1000, 1000, 1000, 1000, 1000]).perfect).toBe(false);
  });

  it("shares one mark per item by accuracy band, with no prices", () => {
    const { shareBody } = summarize([100, 91, 130, 50, 300], [100, 100, 100, 100, 100]);
    const { hit, near, miss } = SHARE_EMOJI;
    expect(shareBody).toBe(`${PAW} ${hit}${hit}${near}${miss}${miss}`);
    expect(shareBody).not.toMatch(/[\d$]/);
    expect([band(90), band(89.9), band(60), band(59.9)]).toEqual(["spot", "close", "close", "off"]);
  });
});
