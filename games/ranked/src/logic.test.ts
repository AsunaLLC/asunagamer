import { expect, it } from "vitest";
import { findRepeats } from "@purrhaps/core";
import { isMetricUnit } from "@purrhaps/sdk/units";
import { pairs } from "@purrhaps/play/pairs";
import library from "../../../content/levels/ranked.json";
import pkg from "../package.json";
import { INTRO } from "./demo";
import { contentKeys, parsePuzzle } from "./content";
import { PASS_OUT_OF_PLACE, PASS_SCORE, shelf } from "./logic";

const PUZZLE = parsePuzzle({
  title: "Equatorial diameter: largest first",
  unit: "km",
  source: "NASA, Planet Sizes and Locations in Our Solar System (April 2025)",
  entries: [
    { label: "Jupiter", value: 142984 }, { label: "Saturn", value: 120536 },
    { label: "Uranus", value: 51118 }, { label: "Neptune", value: 49528 },
    { label: "Earth", value: 12756 }, { label: "Venus", value: 12104 },
    { label: "Mars", value: 6792 }, { label: "Mercury", value: 4880 },
  ],
});
import { outcomeOf, reviewRows } from "./score";

const { entries } = shelf(PUZZLE);
const ids = (names: string[]) => names.map((name) => entries.findIndex((e) => e.label === name));
const BY_SIZE = ["Jupiter", "Saturn", "Uranus", "Neptune", "Earth", "Venus", "Mars", "Mercury"];
const FROM_SUN = ["Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"];

it("gives full credit for decreasing diameter, not distance from the Sun", () => {
  expect(pairs(ids(BY_SIZE))).toBe(28);
  expect(pairs(ids(FROM_SUN))).toBe(8);
});

it("shows a plain score from planets out of place: 100 at none, passing at 2 or fewer", () => {
  expect(outcomeOf(ids(BY_SIZE), PASS_OUT_OF_PLACE)).toMatchObject({
    outcome: "won", perfect: true, score: 100, scoreLabel: "Score 100",
  });
  // Both classic mix-ups: Uranus/Neptune and Earth/Venus.
  const close = ids(["Jupiter", "Saturn", "Neptune", "Uranus", "Venus", "Earth", "Mars", "Mercury"]);
  expect(outcomeOf(close, PASS_OUT_OF_PLACE)).toMatchObject({ outcome: "won", perfect: false, misplaced: 2, score: 65, scoreLabel: "Score 65" });
  expect(outcomeOf([0, 1, 2, 3, 7, 6, 5, 4], PASS_OUT_OF_PLACE)).toMatchObject({ outcome: "lost", misplaced: 3, score: 30 });
  expect(outcomeOf([7, 6, 5, 4, 3, 2, 1, 0], PASS_OUT_OF_PLACE)).toMatchObject({ outcome: "lost", misplaced: 7, score: 10, scoreLabel: "Score 10" });
  expect(outcomeOf(ids(FROM_SUN), PASS_OUT_OF_PLACE)).toMatchObject({ outcome: "lost", misplaced: 4, score: 20 });
});

it("draws the pass line between 2 and 3 out of place", () => {
  // Jupiter dropped to the end is one to move, however far it pushes the rest.
  expect(outcomeOf([1, 2, 3, 4, 5, 6, 7, 0], PASS_OUT_OF_PLACE)).toMatchObject({ outcome: "won", misplaced: 1, score: 85 });
  expect(outcomeOf([2, 1, 0, 3, 4, 5, 6, 7], PASS_OUT_OF_PLACE)).toMatchObject({ outcome: "won", misplaced: 2 });
  expect(outcomeOf([3, 2, 1, 0, 4, 5, 6, 7], PASS_OUT_OF_PLACE)).toMatchObject({ outcome: "lost", misplaced: 3 });
  // Players see the same line as a score.
  expect(PASS_SCORE).toBe(65);
  expect(outcomeOf([2, 1, 0, 3, 4, 5, 6, 7], PASS_OUT_OF_PLACE).score).toBe(PASS_SCORE);
});

it("shares squares per spot and a cat line, never a planet, diameter, count or the header's score", () => {
  const order = ids(["Saturn", "Jupiter", "Uranus", "Neptune", "Earth", "Venus", "Mercury", "Mars"]);
  const { shareBody, exact } = outcomeOf(order, PASS_OUT_OF_PLACE);
  expect(exact).toBe(4);
  expect(shareBody).toBe("🟧🟧🟪🟪🟪🟪🟧🟧\n😼 Shelf saved");
  expect(outcomeOf(ids(BY_SIZE), PASS_OUT_OF_PLACE).shareBody).toBe("🟪🟪🟪🟪🟪🟪🟪🟪\n😻 Purrfect shelf");
  expect(outcomeOf([7, 6, 5, 4, 3, 2, 1, 0], PASS_OUT_OF_PLACE).shareBody).toBe("⬛⬛⬛🟧🟧⬛⬛⬛\n🙀 Knocked off the shelf");
  expect(shareBody).not.toMatch(/pair|out of place|score|\d/i);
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

it("rejects shelves that aren't eight entries in strict answer order", () => {
  const e = PUZZLE.entries;
  expect(() => parsePuzzle({ ...PUZZLE, entries: e.slice(1) })).toThrow(/exactly 8/);
  expect(() => parsePuzzle({ ...PUZZLE, entries: [e[1], e[0], ...e.slice(2)] })).toThrow(/answer order/);
  expect(() => parsePuzzle({ ...PUZZLE, entries: [e[0], { ...e[1], value: e[0]!.value }, ...e.slice(2)] })).toThrow(/no ties/);
  expect(() => parsePuzzle({ ...PUZZLE, source: "" })).toThrow(/source/);
  expect(() => parsePuzzle({ seed: 9 })).toThrow();
  // Smallest first is fine too.
  expect(parsePuzzle({ ...PUZZLE, entries: [...e].reverse() }).entries[0]!.label).toBe("Mercury");
});

it("keys content by the ranking and its entries", () => {
  expect(contentKeys(PUZZLE).answer).toMatch(/^Equatorial diameter: largest first: Jupiter > Saturn/);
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
  const labels = [[0, 1, 2, 3, 4, 5, 6, 7], [7, 6, 5, 4, 3, 2, 1, 0]].map((o) => outcomeOf(o, PASS_OUT_OF_PLACE).scoreLabel);
  const text = [INTRO.title, INTRO.tagline, ...INTRO.rules, ...INTRO.demo.map((s) => s.caption), ...labels,
    pkg.purrhaps.title, pkg.purrhaps.tagline, pkg.purrhaps.rules];
  for (const line of text) expect(line).not.toMatch(emoji);
  expect(outcomeOf([0, 1, 2, 3, 4, 5, 6, 7], PASS_OUT_OF_PLACE).shareBody).toMatch(emoji);
});

it("levels are valid puzzles that repeat no daily or each other", () => {
  const days = Object.values(
    import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
      eager: true,
      import: "default",
    }),
  );
  const queued = days.flatMap((d) => d.puzzles.filter((x) => x.game === "ranked").map((x) => parsePuzzle(x.puzzle)));
  expect(queued.length).toBeGreaterThan(0);
  expect(library.game).toBe("ranked");
  expect(library.levels).toHaveLength(3);
  const levels = library.levels.map((l) => parsePuzzle(l.puzzle));
  // Every level's measure converts for players who use imperial units.
  for (const l of levels) expect(isMetricUnit(l.unit)).toBe(true);
  const keyed = [...queued, ...levels].map((p, i) => ({ puzzleNumber: i + 1, slot: 1, game: "ranked", keys: contentKeys(p) }));
  expect(findRepeats(keyed)).toEqual([]);
});

it("tells players their score plainly: no pairs, no out-of-place counts", () => {
  const text = [...INTRO.rules, ...INTRO.demo.map((s) => s.caption), pkg.purrhaps.rules];
  for (const line of text) expect(line).not.toMatch(/\bpairs?\b|out of place|purrfect/i);
  const rules = [...INTRO.rules, pkg.purrhaps.rules].join(" ");
  expect(rules).toContain("closer your order is to the real one, the higher your score");
  expect(rules).toContain("scores 100");
  expect(rules).toContain(`${PASS_SCORE} or more beats Mewtex`);
  expect(pkg.purrhaps.rules).toContain(`${PASS_SCORE} or more beats Mewtex`);
});
