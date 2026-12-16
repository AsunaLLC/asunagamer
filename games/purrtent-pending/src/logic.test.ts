import { describe, expect, it } from "vitest";
// The first day Mewtex scheduled this game on (content/daily/ holds days of three puzzles).
const content = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles).find((p) => p.game === "purrtent-pending")!;
import pkg from "../package.json";
import {
  assign,
  cardsOf,
  countsOf,
  isRepeat,
  isValidFiling,
  isValidPuzzle,
  matchCount,
  type Puzzle,
  restoreState,
  resultOf,
  startingDraft,
  type State,
  statusOf,
  unassign,
} from "./logic";

const puzzle = content.puzzle as Puzzle;
const MAX = pkg.purrhaps.maxTries;
// Today's drawings: mousetrap, barcode, straw, mouse, spring.
const ANSWER = ["Mousetrap", "Barcode", "Bendy straw", "Computer mouse", "Walking spring toy"];
// Barcode and mouse filed as decoys: 3 of 5.
const THREE = ["Mousetrap", "Vinyl record", "Bendy straw", "Tape measure", "Walking spring toy"];
// Straw and spring swapped: 3 of 5.
const SWAPPED = ["Mousetrap", "Barcode", "Walking spring toy", "Computer mouse", "Bendy straw"];
const NONE = ["Barcode", "Mousetrap", "Dartboard", "Vinyl record", "Tape measure"];
const play = (...filings: string[][]): State => ({ filings });

describe("scheduled content", () => {
  it("is today's valid puzzle", () => {
    expect(content.game).toBe(pkg.purrhaps.id);
    expect(isValidPuzzle(content.puzzle)).toBe(true);
  });

  it("never uses a brand name as an answer or decoy", () => {
    const brands = /slinky|lego|velcro|flexi?-?straw|victor|xerox|frisbee|hula/i;
    for (const card of cardsOf(puzzle)) expect(card).not.toMatch(brands);
  });
});

describe("puzzle validation", () => {
  const drawing = puzzle.drawings[0]!;
  it.each([
    ["not an object", null],
    ["four drawings", { ...puzzle, drawings: puzzle.drawings.slice(0, 4) }],
    ["an unbundled image", { ...puzzle, drawings: [{ ...drawing, image: "toaster" }, ...puzzle.drawings.slice(1)] }],
    ["a prototype key as image", { ...puzzle, drawings: [{ ...drawing, image: "constructor" }, ...puzzle.drawings.slice(1)] }],
    ["the same image twice", { ...puzzle, drawings: [drawing, drawing, ...puzzle.drawings.slice(2)] }],
    ["a bad patent number", { ...puzzle, drawings: [{ ...drawing, patent: "528671" }, ...puzzle.drawings.slice(1)] }],
    ["a bad year", { ...puzzle, drawings: [{ ...drawing, year: 1894.5 }, ...puzzle.drawings.slice(1)] }],
    ["a multi-line note", { ...puzzle, drawings: [{ ...drawing, note: "a\nb" }, ...puzzle.drawings.slice(1)] }],
    ["one decoy", { ...puzzle, decoys: ["Dartboard"] }],
    ["five decoys", { ...puzzle, decoys: ["a", "b", "c", "d", "e"] }],
    ["a decoy that is an answer", { ...puzzle, decoys: ["Dartboard", "barcode"] }],
    ["a padded decoy", { ...puzzle, decoys: ["Dartboard", " Stapler"] }],
    ["no source", { ...puzzle, source: "" }],
  ])("rejects %s", (_, p) => expect(isValidPuzzle(p)).toBe(false));

  it("lists every card once, in a fixed order", () => {
    expect(cardsOf(puzzle)).toEqual([
      "Barcode",
      "Bendy straw",
      "Computer mouse",
      "Dartboard",
      "Mousetrap",
      "Tape measure",
      "Vinyl record",
      "Walking spring toy",
    ]);
  });

  it("only files five different cards from today's set", () => {
    expect(isValidFiling(ANSWER, puzzle)).toBe(true);
    expect(isValidFiling(["Mousetrap", "Mousetrap", "Bendy straw", "Computer mouse", "Barcode"], puzzle)).toBe(false);
    expect(isValidFiling(["Toaster", "Barcode", "Bendy straw", "Computer mouse", "Mousetrap"], puzzle)).toBe(false);
    expect(isValidFiling(ANSWER.slice(0, 4), puzzle)).toBe(false);
  });
});

describe("filing feedback", () => {
  it("counts matches without saying which", () => {
    expect(countsOf(play(ANSWER, THREE, SWAPPED, NONE), puzzle)).toEqual([5, 3, 3, 0]);
    expect(matchCount(["Mousetrap", null, null, null, null], ANSWER)).toBe(1);
  });

  it("wins on a full match and loses exactly at the last paw", () => {
    expect(statusOf(play(THREE), puzzle, MAX)).toBe("playing");
    expect(statusOf(play(THREE, ANSWER), puzzle, MAX)).toBe("won");
    expect(statusOf(play(THREE, THREE, SWAPPED, NONE), puzzle, MAX)).toBe("playing");
    expect(statusOf(play(THREE, THREE, SWAPPED, NONE, SWAPPED), puzzle, MAX)).toBe("lost");
  });

  it("starts the next filing from the last one", () => {
    expect(startingDraft(play())).toEqual([null, null, null, null, null]);
    const state = play(THREE);
    const draft = startingDraft(state);
    expect(draft).toEqual(THREE);
    draft[0] = "Barcode";
    expect(state.filings[0]![0]).toBe("Mousetrap");
  });

  it("spots a filing that repeats an earlier one", () => {
    expect(isRepeat([...THREE], play(SWAPPED, THREE))).toBe(true);
    expect(isRepeat([...ANSWER], play(SWAPPED, THREE))).toBe(false);
  });
});

describe("placing cards", () => {
  it("moves a card from one drawing to another and toggles it off", () => {
    let d = assign([null, null, null, null, null], 0, "Barcode");
    expect(d).toEqual(["Barcode", null, null, null, null]);
    d = assign(d, 3, "Barcode");
    expect(d).toEqual([null, null, null, "Barcode", null]);
    expect(assign(d, 3, "Barcode")).toEqual([null, null, null, null, null]);
  });

  it("swaps out the card a drawing had", () => {
    expect(assign(["Barcode", "Dartboard", null, null, null], 0, "Dartboard")).toEqual(["Dartboard", null, null, null, null]);
  });

  it("takes a card back off the drawings", () => {
    const d = ["Barcode", null, null, null, null];
    expect(unassign(d, "Barcode")).toEqual([null, null, null, null, null]);
    expect(d[0]).toBe("Barcode");
  });
});

describe("results", () => {
  it("is Purrfect on the first filing", () => {
    expect(resultOf(play(ANSWER), puzzle, MAX)).toEqual({
      outcome: "won",
      tries: 1,
      score: 100,
      perfect: true,
      scoreLabel: "1/5 filings · Purrfect claim",
      shareBody: "📜🟪🟪🟪🟪🟪\n🐾🐾🐾🐾",
    });
  });

  it("steps the score down through the tiers", () => {
    expect(resultOf(play(THREE, ANSWER), puzzle, MAX)).toMatchObject({ score: 85, perfect: false, tries: 2 });
    expect(resultOf(play(THREE, SWAPPED, ANSWER), puzzle, MAX)).toMatchObject({ score: 70 });
    expect(resultOf(play(THREE, SWAPPED, NONE, ANSWER), puzzle, MAX)).toMatchObject({ score: 55 });
    const last = resultOf(play(THREE, SWAPPED, NONE, THREE, ANSWER), puzzle, MAX)!;
    expect(last).toMatchObject({ outcome: "won", score: 40, tries: 5, scoreLabel: "5/5 filings · Claim approved" });
    expect(last.shareBody).toBe("📜🟪🟪🟪⬛⬛\n📜🟪🟪🟪⬛⬛\n📜⬛⬛⬛⬛⬛\n📜🟪🟪🟪⬛⬛\n📜🟪🟪🟪🟪🟪\n🙀");
  });

  it("is lost after five wrong filings, keeping partial credit", () => {
    const result = resultOf(play(THREE, SWAPPED, NONE, THREE, NONE), puzzle, MAX)!;
    expect(result).toMatchObject({ outcome: "lost", tries: 5, score: 18, perfect: false, scoreLabel: "Claim rejected · best 3/5 matched" });
    expect(result.shareBody.split("\n").at(-1)).toBe("😼");
  });

  it("keeps labels short and share text spoiler-free", () => {
    for (const state of [play(ANSWER), play(THREE, SWAPPED, NONE, THREE, NONE)]) {
      const { shareBody, scoreLabel } = resultOf(state, puzzle, MAX)!;
      expect(scoreLabel.length).toBeLessThanOrEqual(80);
      expect(scoreLabel).not.toMatch(/\n|\p{Extended_Pictographic}/u);
      expect(shareBody.length).toBeLessThanOrEqual(600);
      for (const card of cardsOf(puzzle)) expect(shareBody).not.toContain(card);
      // The host forwards only emoji-only bodies in this shape (publicShareBody's grid format).
      expect(shareBody).toMatch(/^[\p{Extended_Pictographic}\uFE0F \n]+$/u);
    }
  });

  it("has no result while playing", () => {
    expect(resultOf(play(THREE), puzzle, MAX)).toBeNull();
  });
});

describe("restoreState", () => {
  const empty = [null, null, null, null, null];

  it("drops junk and stops at the end of the game", () => {
    expect(restoreState(null, puzzle, MAX)).toEqual({ filings: [], draft: empty });
    expect(restoreState("x", puzzle, MAX)).toEqual({ filings: [], draft: empty });
    expect(restoreState({ filings: "x" }, puzzle, MAX)).toEqual({ filings: [], draft: empty });
    const saved = { filings: [THREE, ["Mousetrap"], 7, ANSWER, SWAPPED] };
    expect(restoreState(saved, puzzle, MAX)).toEqual({ filings: [THREE, ANSWER] });
    const long = { filings: [THREE, THREE, THREE, THREE, THREE, THREE, ANSWER] };
    expect(restoreState(long, puzzle, MAX).filings).toHaveLength(MAX);
  });

  it("keeps a valid draft and replaces a broken one", () => {
    const draft = ["Mousetrap", "Barcode", null, null, "Walking spring toy"];
    expect(restoreState({ filings: [THREE], draft }, puzzle, MAX).draft).toEqual(draft);
    expect(restoreState({ filings: [THREE], draft: ["Barcode", "Barcode", null, null, null] }, puzzle, MAX).draft).toEqual(THREE);
    expect(restoreState({ filings: [], draft: ["Toaster", null, null, null, null] }, puzzle, MAX).draft).toEqual(empty);
  });

  it("copies arrays so later edits can't rewrite them", () => {
    const filing = [...THREE];
    const state = restoreState({ filings: [filing] }, puzzle, MAX);
    filing[0] = "Barcode";
    expect(state.filings[0]![0]).toBe("Mousetrap");
  });
});
