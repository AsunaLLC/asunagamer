import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import {
  currentRound,
  hints,
  isCorrect,
  isValidPuzzle,
  normalize,
  type Puzzle,
  restoreState,
  resultOf,
  reviewLine,
  type Round,
  roundsPlayed,
  scoreOf,
  shareBody,
  splitLink,
  statusOf,
} from "./logic";

const cheese: Round = {
  clues: ["CAKE", "SWISS", "BLUE", "COTTAGE"],
  answer: "CHEESE",
  links: ["cheesecake", "Swiss cheese", "blue cheese", "cottage cheese"],
};
const fish: Round = { clues: ["CAT", "GOLD", "SWORD", "JELLY"], answer: "FISH", links: ["catfish", "goldfish", "swordfish", "jellyfish"] };
const line: Round = { clues: ["DEAD", "HEAD", "SKY", "LIFE"], answer: "LINE", links: ["deadline", "headline", "skyline", "lifeline"] };
const puzzle: Puzzle = { rounds: [cheese, fish, line] };
const MAX = 8;

describe("validation", () => {
  it("accepts three rounds whose links contain clue and answer", () => {
    expect(isValidPuzzle(puzzle)).toBe(true);
    expect(parsePuzzle(puzzle)).toBe(puzzle);
  });
  it("needs exactly three rounds, each well formed", () => {
    expect(isValidPuzzle({ rounds: [cheese, fish] })).toBe(false);
    expect(isValidPuzzle({ rounds: [cheese, fish, line, cheese] })).toBe(false);
    expect(isValidPuzzle(cheese)).toBe(false);
    expect(() => parsePuzzle(cheese)).toThrow(/three rounds/);
    const bad = (r: Partial<Round>) => ({ rounds: [cheese, fish, { ...line, ...r }] });
    expect(isValidPuzzle(bad({ clues: line.clues.slice(0, 3) }))).toBe(false);
    expect(isValidPuzzle(bad({ links: ["deadline", "headline", "skyline", "lifeboat"] }))).toBe(false);
    expect(isValidPuzzle(bad({ answer: "" }))).toBe(false);
    expect(isValidPuzzle(bad({ accept: [3 as unknown as string] }))).toBe(false);
  });
  it("rejects a word that would solve two rounds", () => {
    expect(isValidPuzzle({ rounds: [cheese, fish, cheese] })).toBe(false);
    expect(isValidPuzzle({ rounds: [cheese, fish, { ...line, accept: ["fish"] }] })).toBe(false);
  });
  it("keys content by all three answers and all twelve clues", () => {
    expect(contentKeys(puzzle)).toEqual({ answer: "cheese fish line", options: [...cheese.clues, ...fish.clues, ...line.clues] });
    expect(contentKeys({ rounds: [line, cheese, fish] }).answer).toBe("cheese fish line");
  });
});

describe("guessing", () => {
  it("ignores case, spaces and punctuation", () => {
    expect(normalize(" Chee-se! ")).toBe("cheese");
    expect(isCorrect("cheese", cheese)).toBe(true);
    expect(isCorrect("cheeses", cheese)).toBe(false);
    expect(isCorrect("cheeses", { ...cheese, accept: ["cheeses"] })).toBe(true);
  });
  it("adds a hint for each miss in the round", () => {
    expect(hints(cheese, 0)).toEqual({ clues: ["CAKE", "SWISS", "BLUE"], length: null, first: null });
    expect(hints(cheese, 1).clues).toHaveLength(4);
    expect(hints(cheese, 2)).toMatchObject({ length: 6, first: null });
    expect(hints(cheese, 3)).toMatchObject({ length: 6, first: "C" });
  });
  it("moves to the next word after each correct guess, with fresh hints", () => {
    const state = { guesses: ["bread", "milk", "cheese", "tuna"] };
    const played = roundsPlayed(state, puzzle);
    expect(played.map((r) => [r.round.answer, r.guesses, r.solved])).toEqual([
      ["CHEESE", ["bread", "milk", "cheese"], true],
      ["FISH", ["tuna"], false],
    ]);
    expect(currentRound(state, puzzle).round).toBe(fish);
    expect(currentRound({ guesses: [] }, puzzle)).toEqual({ round: cheese, guesses: [], solved: false });
    // Solving a round opens the next one straight away.
    expect(currentRound({ guesses: ["cheese"] }, puzzle)).toEqual({ round: fish, guesses: [], solved: false });
  });
  it("counts a later round's answer as a miss until that round", () => {
    expect(roundsPlayed({ guesses: ["fish", "cheese"] }, puzzle)[0]!.guesses).toEqual(["fish", "cheese"]);
  });
  it("wins only when all three are found, and loses when the shared tries run out", () => {
    expect(statusOf({ guesses: ["cheese", "fish"] }, puzzle, MAX)).toBe("playing");
    expect(statusOf({ guesses: ["cheese", "fish", "line"] }, puzzle, MAX)).toBe("won");
    expect(statusOf({ guesses: ["x", "cheese", "y", "fish", "line"] }, puzzle, 5)).toBe("won");
    expect(statusOf({ guesses: ["x", "cheese", "y", "fish", "z"] }, puzzle, 5)).toBe("lost");
  });
  it("restores only sensible guesses", () => {
    expect(restoreState({ guesses: ["bread", 3, "", "!!", "cheese"] }, 5).guesses).toEqual(["bread", "cheese"]);
    expect(restoreState({ guesses: Array(20).fill("x") }, MAX).guesses).toHaveLength(MAX);
    expect(restoreState("junk", MAX)).toEqual({ guesses: [] });
  });
});

describe("scoring", () => {
  /** Find each word on the given try within its round. */
  const play = (...tries: number[]) => ({
    guesses: [cheese, fish, line].flatMap((r, i) => [...Array((tries[i] ?? 1) - 1).fill(`miss${i}`).map((m, j) => `${m}x${j}`), r.answer]),
  });
  it("steps from Purrfect at three guesses down to a pass on the last try", () => {
    expect([3, 4, 5, 6, 7, 8].map((used) => scoreOf(play(1, 1, used - 2), puzzle, MAX).score)).toEqual([100, 88, 76, 64, 52, 40]);
    expect(scoreOf(play(1, 1, 1), puzzle, MAX)).toEqual({ score: 100, perfect: true, scoreLabel: "Solved in 3/8" });
    expect(scoreOf(play(2, 1, 2), puzzle, MAX)).toEqual({ score: 76, perfect: false, scoreLabel: "Solved in 5/8" });
  });
  it("lands on each Score tier boundary", () => {
    expect(scoreOf(play(2, 1, 1), puzzle, MAX).score).toBeGreaterThanOrEqual(80);
    expect(scoreOf(play(2, 2, 1), puzzle, MAX).score).toBeLessThan(80);
    expect(scoreOf(play(2, 2, 2), puzzle, MAX).score).toBeGreaterThanOrEqual(60);
    expect(scoreOf(play(3, 2, 2), puzzle, MAX).score).toBeLessThan(60);
  });
  it("scores a loss as zero, even with words found", () => {
    const lost = { guesses: ["cheese", "fish", "a", "b", "c", "d", "e", "f"] };
    expect(resultOf(lost, puzzle, MAX)).toEqual({
      outcome: "lost",
      tries: 8,
      shareBody: "🟪\n🟪\n⬛⬛⬛⬛⬛⬛\n😿",
      score: 0,
      perfect: false,
      scoreLabel: "Out of tries",
    });
  });
  it("shares one row per word and the tries left, without any answer or guess", () => {
    const won = resultOf(play(1, 3, 2), puzzle, MAX);
    expect(won).toMatchObject({ outcome: "won", tries: 6, score: 64, perfect: false });
    expect(won.shareBody).toBe("🟪\n⬛⬛🟪\n⬛🟪\n🐾🐾");
    expect(resultOf(play(2, 2, 4), puzzle, MAX).shareBody).toBe("⬛🟪\n⬛🟪\n⬛⬛⬛🟪");
    const text = `${won.scoreLabel} ${won.shareBody}`.toLowerCase();
    for (const word of ["cheese", "fish", "line", "miss"]) expect(text).not.toContain(word);
    expect(won.shareBody.length).toBeLessThanOrEqual(600);
  });
});

describe("results review", () => {
  it("splits each link around the answer, keeping its own spelling", () => {
    expect(splitLink("cheesecake", "CAKE", "CHEESE")).toEqual(["", "cheese", "cake"]);
    expect(splitLink("Swiss cheese", "SWISS", "CHEESE")).toEqual(["Swiss ", "cheese", ""]);
    expect(splitLink("ice-cream cone", "CONE", "icecream")).toEqual(["", "ice-cream", " cone"]);
  });
  it("prefers the answer outside the clue", () => {
    expect(splitLink("fireman fire", "FIREMAN", "FIRE")).toEqual(["fireman ", "fire", ""]);
  });
  it("sums up the whole puzzle in plain words", () => {
    expect(reviewLine({ guesses: ["cheese", "fish", "line"] }, puzzle, MAX)).toBe("All three words on the first guess.");
    expect(reviewLine({ guesses: ["a", "cheese", "fish", "line"] }, puzzle, MAX)).toBe("All three words in 4 of 8 tries.");
    expect(reviewLine({ guesses: ["cheese", "a", "b"] }, puzzle, 3)).toBe("Out of tries on word 2 of 3. You found 1.");
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "common-thread").map((p) => [file, p] as const));
  it("is scheduled at least once", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => {
    expect(isValidPuzzle(day.puzzle)).toBe(true);
  });
  it("never brings a word or a clue set back on a later day", () => {
    const rounds = mine.flatMap(([, day]) => (day.puzzle as Puzzle).rounds);
    expect(new Set(rounds.map((r) => normalize(r.answer))).size).toBe(rounds.length);
    expect(new Set(rounds.map((r) => r.clues.map(normalize).sort().join("|"))).size).toBe(rounds.length);
  });
});

describe("playtest levels", () => {
  const files = import.meta.glob<{ game: string; levels: { name: string; puzzle: unknown }[] }>("../../../content/playtest/common-thread.json", {
    eager: true,
    import: "default",
  });
  const levels = Object.values(files).flatMap((f) => f.levels);
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "common-thread").map((p) => p.puzzle));
  const clueSet = (r: Round) => r.clues.map(normalize).sort().join("|");

  it("are three named levels for this game", () => {
    expect(Object.values(files).map((f) => f.game)).toEqual(["common-thread"]);
    expect(levels.map((l) => l.name.trim().length > 0)).toEqual([true, true, true]);
  });
  it.each(levels)("$name passes parsePuzzle", ({ puzzle }) => {
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });
  it("could be promoted: no word or clue set already in the queue, and none repeated", () => {
    const rounds = [...queued, ...levels.map((l) => parsePuzzle(l.puzzle))].flatMap((p) => p.rounds);
    expect(new Set(rounds.map((r) => normalize(r.answer))).size).toBe(rounds.length);
    expect(new Set(rounds.map(clueSet)).size).toBe(rounds.length);
  });
});
