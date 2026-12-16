import { expect, it } from "vitest";
import { pairs } from "@purrhaps/play/pairs";
import pkg from "../package.json";
import { INTRO } from "./demo";
import { diameters, PASS_PAIRS } from "./logic";
import { outcomeOf, reviewRows } from "./score";

const { entries } = diameters();
const ids = (names: string[]) => names.map((name) => entries.findIndex((e) => e.label === name));
const BY_SIZE = ["Jupiter", "Saturn", "Uranus", "Neptune", "Earth", "Venus", "Mars", "Mercury"];
const FROM_SUN = ["Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"];

it("gives full credit for decreasing diameter, not distance from the Sun", () => {
  expect(pairs(ids(BY_SIZE))).toBe(28);
  expect(pairs(ids(FROM_SUN))).toBe(8);
});

it("is purrfect only at 28/28 and passes from 20 pairs", () => {
  expect(outcomeOf(ids(BY_SIZE), PASS_PAIRS)).toMatchObject({
    outcome: "won", perfect: true, score: 100, scoreLabel: "28/28 pairs in order",
  });
  // Both classic mix-ups: Uranus/Neptune and Earth/Venus.
  const close = ids(["Jupiter", "Saturn", "Neptune", "Uranus", "Venus", "Earth", "Mars", "Mercury"]);
  expect(outcomeOf(close, PASS_PAIRS)).toMatchObject({ outcome: "won", perfect: false, pairs: 26, score: 93 });
  expect(outcomeOf([0, 1, 2, 3, 7, 6, 5, 4], PASS_PAIRS)).toMatchObject({ outcome: "won", pairs: 22, score: 79 });
  expect(outcomeOf([7, 6, 5, 4, 3, 2, 1, 0], PASS_PAIRS)).toMatchObject({ outcome: "lost", pairs: 0, score: 0 });
  expect(outcomeOf(ids(FROM_SUN), PASS_PAIRS)).toMatchObject({ outcome: "lost", score: 29 });
});

it("draws the pass line between 19 and 20 pairs", () => {
  // Jupiter last (-7) plus one or two neighbour swaps.
  expect(outcomeOf([2, 1, 3, 4, 5, 6, 7, 0], PASS_PAIRS)).toMatchObject({ outcome: "won", pairs: 20, score: 71 });
  expect(outcomeOf([2, 1, 4, 3, 5, 6, 7, 0], PASS_PAIRS)).toMatchObject({ outcome: "lost", pairs: 19, score: 68 });
});

it("shares squares per spot and a cat face, never a planet, diameter or the header's score", () => {
  const order = ids(["Saturn", "Jupiter", "Uranus", "Neptune", "Earth", "Venus", "Mercury", "Mars"]);
  const { shareBody, exact } = outcomeOf(order, PASS_PAIRS);
  expect(exact).toBe(4);
  expect(shareBody).toBe("🟧🟧🟪🟪🟪🟪🟧🟧\n😼 4/8 planets in the right spot");
  expect(outcomeOf(ids(BY_SIZE), PASS_PAIRS).shareBody).toBe("🟪🟪🟪🟪🟪🟪🟪🟪\n😻 8/8 planets in the right spot");
  expect(outcomeOf([7, 6, 5, 4, 3, 2, 1, 0], PASS_PAIRS).shareBody).toBe("⬛⬛⬛🟧🟧⬛⬛⬛\n🙀 0/8 planets in the right spot");
  expect(shareBody).not.toContain("pairs");
  for (const { label } of entries) expect(shareBody).not.toContain(label);
  expect(shareBody).not.toMatch(/km|\d{3}/);
});

it("puts each pick beside the answer with both diameters", () => {
  const rows = reviewRows(ids(["Saturn", "Jupiter", "Uranus", "Neptune", "Earth", "Venus", "Mercury", "Mars"]), entries);
  expect(rows[0]).toEqual({
    rank: 1,
    yours: { label: "Saturn", value: "120,536 km", mark: "near", off: 1 },
    answer: { label: "Jupiter", value: "142,984 km", size: 1 },
  });
  expect(rows[2]!.yours).toMatchObject({ label: "Uranus", mark: "hit", off: 0 });
  expect(rows[7]!.answer).toMatchObject({ label: "Mercury", value: "4,880 km" });
  const far = reviewRows([7, 1, 2, 3, 4, 5, 6, 0], entries);
  expect(far[0]!.yours).toMatchObject({ label: "Mercury", mark: "miss", off: 7 });
});

it("lists NASA's equatorial diameters, largest first", () => {
  expect(entries.map((e) => `${e.label} ${e.value}`)).toEqual([
    "Jupiter 142,984 km", "Saturn 120,536 km", "Uranus 51,118 km", "Neptune 49,528 km",
    "Earth 12,756 km", "Venus 12,104 km", "Mars 6,792 km", "Mercury 4,880 km",
  ]);
  expect(entries.every((e) => e.size > 0 && e.size <= 1)).toBe(true);
});

it("keeps emoji out of everything but the share card", () => {
  const emoji = /\p{Extended_Pictographic}/u;
  const labels = [[0, 1, 2, 3, 4, 5, 6, 7], [7, 6, 5, 4, 3, 2, 1, 0]].map((o) => outcomeOf(o, PASS_PAIRS).scoreLabel);
  const text = [INTRO.title, INTRO.tagline, ...INTRO.rules, ...INTRO.demo.map((s) => s.caption), ...labels,
    pkg.purrhaps.title, pkg.purrhaps.tagline, pkg.purrhaps.rules];
  for (const line of text) expect(line).not.toMatch(emoji);
  expect(outcomeOf([0, 1, 2, 3, 4, 5, 6, 7], PASS_PAIRS).shareBody).toMatch(emoji);
});
