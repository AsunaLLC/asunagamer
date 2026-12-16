import { describe, expect, it } from "vitest";
import snapshot from "../data/wikidata.json";
import playtest from "../../../content/playtest/cat-scan.json";
import { contentKeys, parsePuzzle } from "./content";
// The first day Mewtex scheduled this game on (content/daily/ holds days of three puzzles).
const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles).find((p) => p.game === "cat-scan")!;
import {
  Board,
  type Card,
  isValidPuzzle,
  popcount,
  type Puzzle,
  type Question,
  restoreState,
  resultOf,
  scoreFor,
  statusOf,
  steps,
} from "./logic";

const FULL = 0xffff;
const MAX = 6;

/**
 * Card i has bits b0..b3 of i. "Zero?" (card 0 only) shares a group with
 * "Bit 0?", so asking it locks the only scan that tells 4 from 5.
 */
function bitsPuzzle(target = 5): Puzzle {
  const cards: Card[] = Array.from({ length: 16 }, (_, i) => ({
    id: `Q${i + 1}`,
    name: `Card ${i}`,
    facts: { b0: !!(i & 1), b1: !!(i & 2), b2: !!(i & 4), b3: !!(i & 8), zero: i === 0, n: i },
  }));
  const questions: Question[] = [
    ...[0, 1, 2, 3].map((k) => ({ id: `b${k}`, group: k ? `Bit ${k}` : "Low", label: `Bit ${k}`, text: `Bit ${k}?`, test: { op: "is" as const, fact: `b${k}` } })),
    { id: "zero", group: "Low", label: "Zero", text: "Zero?", test: { op: "is", fact: "zero" } },
    { id: "small", group: "Small", label: "Under 3", text: "Under 3?", test: { op: "lt", fact: "n", value: 3 } },
  ];
  return { topic: "cards", cards, questions, target: `Q${target + 1}` };
}

describe("puzzle validation", () => {
  it("accepts a well-formed board", () => {
    expect(isValidPuzzle(bitsPuzzle())).toBe(true);
  });

  it.each<[string, (p: Puzzle) => unknown]>([
    ["15 cards", (p) => ({ ...p, cards: p.cards.slice(1) })],
    ["duplicate card ids", (p) => ({ ...p, cards: p.cards.map((c, i) => (i === 1 ? { ...c, id: "Q1" } : c)) })],
    ["an unknown target", (p) => ({ ...p, target: "Q99" })],
    ["a fact of the wrong type", (p) => ({ ...p, questions: [...p.questions, { id: "bad", group: "X", label: "Bad", text: "Bad?", test: { op: "lt", fact: "b0", value: 1 } }] })],
    ["a question that splits nothing", (p) => ({ ...p, questions: [...p.questions, { id: "all", group: "X", label: "All", text: "All?", test: { op: "lt", fact: "n", value: 99 } }] })],
    ["a question without a group", (p) => ({ ...p, questions: p.questions.map((q, i) => (i === 0 ? { ...q, group: "" } : q)) })],
    ["a board that can't always be cornered", (p) => ({ ...p, questions: p.questions.map((q) => (q.id === "b1" ? { ...q, group: "Low" } : q)) })],
    ["cards no question can tell apart", (p) => ({ ...p, questions: p.questions.filter((q) => q.id !== "b0") })],
    ["too few questions", (p) => ({ ...p, questions: p.questions.slice(0, 3) })],
    ["not an object", () => "nope"],
  ])("rejects %s", (_, mutate) => {
    expect(isValidPuzzle(mutate(bitsPuzzle()))).toBe(false);
  });
});

describe("solver", () => {
  it("finds par as the minimax number of scans", () => {
    const board = new Board(bitsPuzzle());
    expect(board.par).toBe(4);
    expect(board.depth(board.yes[0]!, board.groupBit[0]!)).toBe(3);
    // "Under 3?" leaves 13 cards in the worst case, which still need 4 scans.
    expect(board.worstAfter(FULL, 0, 5)).toBe(5);
    // "Zero?" locks "Bit 0?", so 4 and 5 could never be told apart.
    expect(board.worstAfter(FULL, 0, 4)).toBe(Infinity);
  });

  it("routes to the hidden card optimally and knows the hindsight minimum", () => {
    const board = new Board(bitsPuzzle(0));
    const route = board.route();
    expect(route).toHaveLength(4);
    expect(popcount(route.reduce((m, q) => board.after(m, q), FULL))).toBe(1);
    // Card 0 is singled out by "Zero?" alone.
    expect(board.shortestIsolation()).toBe(1);
    expect(new Board(bitsPuzzle(5)).shortestIsolation()).toBe(4);
  });
});

describe("play", () => {
  it("grades scans as optimal, lucky or costly", () => {
    expect(steps(new Board(bitsPuzzle(5)), ["b0", "small"]).map((s) => s.grade)).toEqual(["hit", "miss"]);
    expect(steps(new Board(bitsPuzzle(5)), ["small", "b3"]).map((s) => s.grade)).toEqual(["miss", "hit"]);
    expect(steps(new Board(bitsPuzzle(0)), ["zero"]).map((s) => s.grade)).toEqual(["near"]);
  });

  it("wins once one card is left, and loses when out of lives or out of useful scans", () => {
    const board = new Board(bitsPuzzle(5));
    expect(statusOf(board, { asked: ["b0", "b1", "b2"] }, MAX)).toBe("playing");
    expect(statusOf(board, { asked: ["b0", "b1", "b2", "b3"] }, MAX)).toBe("won");
    expect(statusOf(board, { asked: ["small", "b3"] }, 2)).toBe("lost");
    // 4 and 5 are left and "Bit 0?" was locked by "Zero?".
    expect(statusOf(board, { asked: ["zero", "b1", "b2", "b3"] }, MAX)).toBe("lost");
  });

  it("scores par as Purrfect and steps down for every extra scan", () => {
    expect(scoreFor(4, 4, MAX, "won")).toBe(100);
    expect(scoreFor(3, 4, MAX, "won")).toBe(100);
    expect(scoreFor(5, 4, MAX, "won")).toBe(85);
    expect(scoreFor(6, 4, MAX, "won")).toBe(40);
    expect(scoreFor(6, 4, 8, "won")).toBe(70);
    expect(scoreFor(8, 4, 8, "won")).toBe(40);
    expect(scoreFor(4, 4, MAX, "lost")).toBe(0);
  });

  it("reports a spoiler-free result", () => {
    const board = new Board(bitsPuzzle(5));
    const perfect = resultOf(board, { asked: ["b0", "b1", "b2", "b3"] }, MAX);
    expect(perfect).toMatchObject({ outcome: "won", tries: 4, score: 100, perfect: true, scoreLabel: "Cornered in 4 scans · Purrfect!" });
    expect(perfect.shareBody).toBe("🟪🟪🟪🟪\n🐾 16 → 8 → 4 → 2 → 1 🐭");

    const slow = resultOf(board, { asked: ["small", "b3", "b2", "b1", "b0"] }, MAX);
    expect(slow).toMatchObject({ outcome: "won", tries: 5, score: 85, perfect: false, scoreLabel: "Cornered in 5 scans · par 4" });
    expect(slow.shareBody).toBe("⬛🟪🟪🟪🟪\n🐾 16 → 13 → 5 → 4 → 2 → 1 🐭");
    for (const text of [...board.puzzle.cards.map((c) => c.name), ...board.puzzle.questions.flatMap((q) => [q.text, q.label])]) {
      expect(slow.shareBody).not.toContain(text);
    }

    const lost = resultOf(board, { asked: ["zero", "b1", "b2", "b3"] }, MAX);
    expect(lost).toMatchObject({ outcome: "lost", tries: 4, score: 0, perfect: false, scoreLabel: "It slipped away · par 4" });
    // Once 4 and 5 can no longer be told apart, every scan is costly.
    expect(lost.shareBody).toBe("⬛⬛⬛⬛\n🐾 16 → 15 → 7 → 4 → 2 💨");
    for (const text of [...board.puzzle.cards.map((c) => c.name), ...board.puzzle.questions.flatMap((q) => [q.text, q.label])]) {
      expect(lost.shareBody).not.toContain(text);
    }
  });
});

describe("restoreState", () => {
  it("replays legal scans and stops at the first bad one", () => {
    const board = new Board(bitsPuzzle(5));
    expect(restoreState({ asked: ["b0", "b1"] }, board, MAX).asked).toEqual(["b0", "b1"]);
    expect(restoreState({ asked: ["b0", "nope", "b1"] }, board, MAX).asked).toEqual(["b0"]);
    expect(restoreState({ asked: ["b0", "b0"] }, board, MAX).asked).toEqual(["b0"]);
    // "Zero?" shares a group with "Bit 0?", so it's locked once that has been asked.
    expect(restoreState({ asked: ["b0", "zero"] }, board, MAX).asked).toEqual(["b0"]);
    // After "Bit 0?" says yes, "Under 3?" still splits {1} from the rest; after "Bit 3?" no, it can't split 5 and 7.
    expect(restoreState({ asked: ["b0", "b3", "b2", "small"] }, board, MAX).asked).toEqual(["b0", "b3", "b2"]);
    expect(restoreState({ asked: ["b0", "b1", "b2", "b3", "small"] }, board, MAX).asked).toHaveLength(4);
    expect(restoreState({ asked: ["b0", "b1", "b2"] }, board, 2).asked).toHaveLength(2);
    expect(restoreState(null, board, MAX).asked).toEqual([]);
    expect(restoreState({ asked: "b0" }, board, MAX).asked).toEqual([]);
  });
});

const boards: [string, Puzzle][] = [
  ["the scheduled puzzle", scheduled.puzzle as unknown as Puzzle],
  ...playtest.levels.map((l): [string, Puzzle] => [`playtest level "${l.name}"`, l.puzzle as unknown as Puzzle]),
];

describe.each(boards)("%s", (_, puzzle) => {
  it("is valid, par 4, with no lucky shortcut", () => {
    expect(isValidPuzzle(puzzle)).toBe(true);
    const board = new Board(puzzle);
    expect(board.par).toBe(4);
    expect(board.shortestIsolation()).toBe(4);
    expect(board.route()).toHaveLength(4);
  });

  it("matches the Wikidata snapshot", () => {
    const films = new Map(snapshot.films.map((f) => [f.qid, f]));
    for (const card of puzzle.cards) {
      const film = films.get(card.id);
      expect(film, card.name).toBeDefined();
      const years = film!.dates.map((d) => Number(d.slice(0, 4)));
      expect(card.facts.year, card.name).toBe(Math.min(...years));
      expect(card.facts.minutes, card.name).toBe(Math.min(...film!.minutes));
      expect(card.facts.bestPicture, card.name).toBe(film!.awards.some((a) => a.qid === "Q102427"));
      expect(card.facts.oscar, card.name).toBe(film!.awards.some((a) => a.label.startsWith("Academy Award for")));
    }
  });
});

describe("playtest levels", () => {
  it("are three fresh boards that could be promoted to real days", () => {
    expect(playtest.game).toBe("cat-scan");
    expect(playtest.levels.map((l) => l.name)).toEqual(["Approachable", "Typical", "Hard"]);
    // Every Cat Scan board in the queue (or another level) uses up its hidden film and its board.
    const queued = Object.values(
      import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
    ).flatMap((d) => d.puzzles).filter((p) => p.game === "cat-scan").map((p) => parsePuzzle(p.puzzle));
    const usedFilms = new Set(queued.flatMap((p) => p.cards.map((c) => c.id)));
    const answers = new Set(queued.map((p) => contentKeys(p).answer));
    const boards = new Set(queued.map((p) => contentKeys(p).options.join()));
    for (const level of playtest.levels) {
      const puzzle = parsePuzzle(level.puzzle);
      const keys = contentKeys(puzzle);
      expect(answers.has(keys.answer), level.name).toBe(false);
      expect(boards.has(keys.options.join()), level.name).toBe(false);
      // The hidden film has never been on an earlier board (other films may come back).
      expect(usedFilms.has(puzzle.target), level.name).toBe(false);
      answers.add(keys.answer);
      boards.add(keys.options.join());
      for (const c of puzzle.cards) usedFilms.add(c.id);
    }
  });
});
