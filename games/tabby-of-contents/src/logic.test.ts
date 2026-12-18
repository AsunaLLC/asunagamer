import { describe, expect, it } from "vitest";
import {
  type Article,
  emptyShelf,
  hits,
  isValidPuzzle,
  letter,
  place,
  pounce,
  pounceBlocker,
  type Puzzle,
  restoreState,
  resultOf,
  rightSince,
  scoreFor,
  scoreOf,
  shareBody,
  type State,
  statusOf,
  titleOrder,
  tray,
  unplace,
} from "./logic";

const MAX = 4;

const article = (title: string): Article => ({
  title,
  sections: [
    { number: "1", text: "Early life" },
    { number: "1.1", text: "The incident" },
    { number: "2", text: "In popular culture" },
  ],
  revision: 1234,
  date: "2026-12-01",
});

const PUZZLE: Puzzle = { articles: ["Fox", "Bee", "Dog", "Ant", "Eel", "Cat"].map(article) };

const fresh = (): State => ({ shelf: emptyShelf(), pounces: [] });

/** Pounce on each shelf in turn (card i gets shelf[i]). */
function play(...shelves: number[][]): State {
  return shelves.reduce<State>((s, shelf) => pounce({ shelf: [...shelf], pounces: s.pounces }, MAX), fresh());
}

const SOLVED = [0, 1, 2, 3, 4, 5];

describe("puzzle validation", () => {
  it("accepts a well-formed puzzle", () => {
    expect(isValidPuzzle(PUZZLE)).toBe(true);
  });

  it.each([
    ["five articles", { articles: PUZZLE.articles.slice(1) }],
    ["duplicate titles", { articles: [...PUZZLE.articles.slice(1), article("bee")] }],
    ["a deep section", { articles: [{ ...article("Gnu"), sections: [{ number: "1.1.1", text: "Too deep" }, { number: "2", text: "Ok" }] }, ...PUZZLE.articles.slice(1)] }],
    ["a multi-line heading", { articles: [{ ...article("Gnu"), sections: [{ number: "1", text: "Two\nlines" }, { number: "2", text: "Ok" }] }, ...PUZZLE.articles.slice(1)] }],
    ["no revision", { articles: [{ ...article("Gnu"), revision: 0 }, ...PUZZLE.articles.slice(1)] }],
    ["a bad date", { articles: [{ ...article("Gnu"), date: "Dec 2026" }, ...PUZZLE.articles.slice(1)] }],
    ["nothing", null],
  ])("rejects %s", (_, p) => {
    expect(isValidPuzzle(p)).toBe(false);
  });
});

describe("placing titles", () => {
  it("shows titles alphabetically and cards by letter", () => {
    expect(titleOrder(PUZZLE).map((i) => PUZZLE.articles[i]!.title)).toEqual(["Ant", "Bee", "Cat", "Dog", "Eel", "Fox"]);
    expect([0, 1, 5].map(letter)).toEqual(["A", "B", "F"]);
  });

  it("moves titles from the shelf to cards, swaps on a full card, and back again, without mutating", () => {
    const start = fresh();
    const a = place(start, MAX, 3, 0);
    expect(start.shelf).toEqual(emptyShelf());
    expect(a.shelf).toEqual([3, null, null, null, null, null]);
    expect(tray(a, PUZZLE)).toEqual([1, 5, 2, 4, 0]); // Bee, Cat, Dog, Eel, Fox
    // Dropping a shelf title on a full card sends that card's title back to the shelf.
    const b = place(a, MAX, 1, 0);
    expect(b.shelf).toEqual([1, null, null, null, null, null]);
    // Moving a title between cards swaps them.
    const c = place(place(b, MAX, 2, 4), MAX, 2, 0);
    expect(c.shelf).toEqual([2, null, null, null, 1, null]);
    expect(unplace(c, MAX, 1).shelf).toEqual([2, null, null, null, null, null]);
    expect(place(c, MAX, 7, 0)).toBe(c);
  });
});

describe("pouncing", () => {
  it("needs every card filled, and a shelf not already pounced on", () => {
    expect(pounceBlocker(fresh(), MAX)).toBe("incomplete");
    const s = play([1, 0, 2, 3, 4, 5]);
    expect(hits(s.pounces[0]!)).toBe(4);
    expect(pounceBlocker(s, MAX)).toBe("repeat");
    expect(pounce(s, MAX)).toBe(s);
    expect(pounceBlocker(place(s, MAX, 0, 0), MAX)).toBeNull();
  });

  it("keeps the titles where they were after a pounce", () => {
    const s = play([1, 0, 2, 3, 4, 5]);
    expect(s.shelf).toEqual([1, 0, 2, 3, 4, 5]);
    expect(statusOf(s, MAX)).toBe("playing");
  });

  it("wins on a full match; after the last check, one swapped pair still passes", () => {
    expect(statusOf(play([1, 0, 2, 3, 4, 5], SOLVED), MAX)).toBe("won");
    expect(statusOf(play([1, 0, 2, 3, 4, 5]), 1)).toBe("won");
    // Two right at best is the chance line: Knocked off.
    const lost = play([1, 0, 3, 2, 4, 5], [0, 2, 1, 4, 3, 5], [5, 4, 3, 2, 1, 0], [1, 2, 0, 4, 3, 5]);
    expect(statusOf(lost, MAX)).toBe("lost");
    expect(place(lost, MAX, 0, 1)).toBe(lost);
  });

  it("tracks when each card became right for good", () => {
    const s = play([1, 0, 2, 3, 4, 5], [0, 1, 3, 2, 4, 5], SOLVED);
    expect([0, 1, 2, 3, 4, 5].map((c) => rightSince(s, c))).toEqual([1, 1, 2, 2, 0, 0]);
    expect(rightSince(play([1, 0, 2, 3, 4, 5]), 0)).toBeNull();
  });
});

describe("scoring", () => {
  it("one check, all six right, is Purrfect", () => {
    const s = play(SOLVED);
    expect(scoreOf(s, 1)).toEqual({ score: 100, perfect: true, scoreLabel: "6/6 cards" });
    expect(resultOf(s, 1)).toMatchObject({ outcome: "won", tries: 1, shareBody: "🟪🟪🟪🟪🟪🟪 🐾" });
  });

  it("one swapped pair is Good, three right Cleared, two or fewer Knocked off", () => {
    expect(resultOf(play([1, 0, 2, 3, 4, 5]), 1)).toMatchObject({ outcome: "won", score: 70, perfect: false, scoreLabel: "4/6 cards" });
    expect(resultOf(play([1, 2, 0, 3, 4, 5]), 1)).toMatchObject({ outcome: "won", score: 30, perfect: false, scoreLabel: "3/6 cards" });
    expect(resultOf(play([1, 2, 0, 4, 3, 5]), 1)).toEqual({
      outcome: "lost",
      tries: 1,
      score: 0,
      perfect: false,
      scoreLabel: "1/6 cards",
      shareBody: "🟪⬛⬛⬛⬛⬛ 😿",
    });
    expect([0, 1, 2, 3, 4, 6].map((n) => scoreFor(n))).toEqual([0, 0, 0, 30, 70, 100]);
  });

  it("extra checks, where a day allows them, cost 15 each", () => {
    expect(scoreOf(play([1, 0, 2, 3, 4, 5], SOLVED), MAX)).toEqual({ score: 85, perfect: false, scoreLabel: "6/6 cards" });
  });

  it("shares only counts, purple first, so the grid can't say which cards were right", () => {
    const s = play([0, 2, 1, 3, 5, 4], SOLVED);
    expect(shareBody(s, MAX)).toBe("🟪🟪⬛⬛⬛⬛\n🟪🟪🟪🟪🟪🟪 🐾");
    const r = resultOf(s, MAX);
    for (const a of PUZZLE.articles) expect(r.shareBody + r.scoreLabel).not.toContain(a.title);
    expect(r.scoreLabel!.length).toBeLessThanOrEqual(80);
  });
});


describe("restoring", () => {
  it("keeps valid distinct pounces and the shelf in progress", () => {
    const saved = { shelf: [2, null, 0, null, null, null], pounces: [[1, 0, 2, 3, 4, 5], [1, 0, 2, 3, 4, 5], [1, 1, 2, 3, 4, 5], "x", [0, 1, 2]] };
    expect(restoreState(saved, MAX)).toEqual({ shelf: [2, null, 0, null, null, null], pounces: [[1, 0, 2, 3, 4, 5]] });
  });

  it("falls back to the last pounce when the shelf is junk, and stops at the end of the game", () => {
    expect(restoreState({ shelf: [0, 0, null, null, null, null], pounces: [[1, 0, 2, 3, 4, 5]] }, MAX).shelf).toEqual([1, 0, 2, 3, 4, 5]);
    const done = restoreState({ shelf: emptyShelf(), pounces: [SOLVED, [1, 0, 2, 3, 4, 5]] }, MAX);
    expect(done).toEqual({ shelf: SOLVED, pounces: [SOLVED] });
  });

  it.each([null, undefined, 3, { pounces: "x", shelf: 2 }])("starts fresh from %s", (saved) => {
    expect(restoreState(saved, MAX)).toEqual(fresh());
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "tabby-of-contents").map((p) => [file, p] as const));

  it("is scheduled", () => {
    expect(mine.length).toBeGreaterThan(0);
  });

  it.each(mine)("%s is a valid puzzle that gives nothing away by position", (_, day) => {
    expect(isValidPuzzle(day.puzzle)).toBe(true);
    const puzzle = day.puzzle as Puzzle;
    // No card sits in the same slot as its title in the alphabetical list.
    titleOrder(puzzle).forEach((article, slot) => expect(article).not.toBe(slot));
    // No heading spells out its own article's title.
    for (const a of puzzle.articles) {
      for (const s of a.sections) expect(s.text.toLowerCase()).not.toContain(a.title.toLowerCase());
    }
  });
});
