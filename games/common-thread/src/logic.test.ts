import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import {
  currentRound,
  hints,
  isCorrect,
  isValidRound,
  isValidPuzzle,
  normalize,
  type Puzzle,
  restoreState,
  resultOf,
  type Round,
  roundsPlayed,
  scoreOf,
  shareBody,
  splitLink,
  statusOf,
  triesLeft,
  triesPerWord,
  wordScore,
} from "./logic";

const cheese: Round = {
  clues: ["CAKE", "SWISS", "BLUE", "COTTAGE"],
  answer: "CHEESE",
  links: ["cheesecake", "Swiss cheese", "blue cheese", "cottage cheese"],
};
const fish: Round = { clues: ["CAT", "GOLD", "SWORD", "JELLY"], answer: "FISH", links: ["catfish", "goldfish", "swordfish", "jellyfish"] };
const line: Round = { clues: ["DEAD", "HEAD", "SKY", "LIFE"], answer: "LINE", links: ["deadline", "headline", "skyline", "lifeline"] };
const puzzle: Puzzle = { rounds: [cheese, fish, line] };
const MAX = 12; // 4 tries per word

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
  it("starts on two clues and adds a hint for each miss: a clue, a clue, then the length", () => {
    expect(hints(cheese, 0)).toEqual({ clues: ["CAKE", "SWISS"], length: null, first: null });
    expect(hints(cheese, 1)).toEqual({ clues: ["CAKE", "SWISS", "BLUE"], length: null, first: null });
    expect(hints(cheese, 2)).toEqual({ clues: ["CAKE", "SWISS", "BLUE", "COTTAGE"], length: null, first: null });
    expect(hints(cheese, 3)).toMatchObject({ length: 6, first: null });
  });
  it("accepts a link by meaning: a short line naming the clue and the answer", () => {
    const moon = { clues: ["CRATER", "TIDE", "HONEY", "BLUE"], answer: "MOON", links: ["The Moon has craters", "The Moon pulls the tide", "honeymoon", "blue moon"] };
    expect(isValidRound(moon)).toBe(true);
    expect(isValidRound({ ...moon, links: ["The Sun has craters", ...moon.links.slice(1)] })).toBe(false);
  });
  it("splits the manifest's tries evenly across the three words", () => {
    expect(triesPerWord(12)).toBe(4);
    expect(triesPerWord(15)).toBe(5);
    expect(triesPerWord(2)).toBe(1);
  });
  it("moves to the next word after each correct guess, with fresh hints and tries", () => {
    const state = { guesses: ["bread", "milk", "cheese", "tuna"] };
    const played = roundsPlayed(state, puzzle, MAX);
    expect(played.map((r) => [r.round.answer, r.guesses, r.solved, r.ended])).toEqual([
      ["CHEESE", ["bread", "milk", "cheese"], true, true],
      ["FISH", ["tuna"], false, false],
    ]);
    expect(currentRound(state, puzzle, MAX).round).toBe(fish);
    expect(triesLeft(state, puzzle, MAX)).toBe(3);
    expect(currentRound({ guesses: [] }, puzzle, MAX)).toEqual({ round: cheese, guesses: [], solved: false, ended: false });
    // Solving a round opens the next one straight away, with all its tries.
    expect(currentRound({ guesses: ["cheese"] }, puzzle, MAX)).toEqual({ round: fish, guesses: [], solved: false, ended: false });
    expect(triesLeft({ guesses: ["cheese"] }, puzzle, MAX)).toBe(4);
  });
  it("ends a word on its last try and moves on, so every word is reached", () => {
    const state = { guesses: ["a", "b", "c", "d", "tuna"] };
    const played = roundsPlayed(state, puzzle, MAX);
    expect(played.map((r) => [r.round.answer, r.solved, r.ended])).toEqual([
      ["CHEESE", false, true],
      ["FISH", false, false],
    ]);
    expect(triesLeft(state, puzzle, MAX)).toBe(3);
    expect(statusOf(state, puzzle, MAX)).toBe("playing");
  });
  it("counts a later round's answer as a miss until that round", () => {
    expect(roundsPlayed({ guesses: ["fish", "cheese"] }, puzzle, MAX)[0]!.guesses).toEqual(["fish", "cheese"]);
  });
  it("finishes once all three words have ended, won or lost by the averaged score", () => {
    expect(statusOf({ guesses: ["cheese", "fish"] }, puzzle, MAX)).toBe("playing");
    expect(statusOf({ guesses: ["cheese", "fish", "line"] }, puzzle, MAX)).toBe("won");
    // One word missed, two found on the first try: (100 + 0 + 100) / 3 = 67.
    expect(statusOf({ guesses: ["cheese", "a", "b", "c", "d", "line"] }, puzzle, MAX)).toBe("won");
    // Only one word found: 33, still Cleared. No word found is Knocked off.
    expect(statusOf({ guesses: ["cheese", "a", "b", "c", "d", "e", "f", "g", "h"] }, puzzle, MAX)).toBe("won");
    expect(statusOf({ guesses: ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"] }, puzzle, MAX)).toBe("lost");
  });
  it("restores only sensible guesses", () => {
    expect(restoreState({ guesses: ["bread", 3, "", "!!", "cheese"] }, 5).guesses).toEqual(["bread", "cheese"]);
    expect(restoreState({ guesses: Array(20).fill("x") }, MAX).guesses).toHaveLength(MAX);
    expect(restoreState("junk", MAX)).toEqual({ guesses: [] });
  });
});

describe("scoring", () => {
  const miss = (i: number, n: number) => Array.from({ length: n }, (_, j) => `miss${i}x${j}`);
  /** Find each word on the given try within its round; 0 means it got away after every try. */
  const play = (...tries: number[]) => ({
    guesses: [cheese, fish, line].flatMap((r, i) => (tries[i] === 0 ? miss(i, 4) : [...miss(i, (tries[i] ?? 1) - 1), r.answer])),
  });
  it("scores each word on its own: 100, 80, 60, 40 by try, 0 when it got away", () => {
    const words = (state: { guesses: string[] }) => roundsPlayed(state, puzzle, MAX).map((r) => wordScore(r, MAX));
    expect(words(play(1, 2, 3))).toEqual([100, 80, 60]);
    expect(words(play(4, 0, 1))).toEqual([40, 0, 100]);
    expect(wordScore({ round: cheese, guesses: ["cheese"], solved: true, ended: true }, 3)).toBe(100);
  });
  it("adds the three words into the result line and averages them into the score", () => {
    expect(scoreOf(play(1, 1, 1), puzzle, MAX)).toEqual({ score: 100, perfect: true, scoreLabel: "300/300 points" });
    expect(scoreOf(play(1, 2, 3), puzzle, MAX)).toEqual({ score: 80, perfect: false, scoreLabel: "240/300 points" });
    expect(scoreOf(play(2, 2, 3), puzzle, MAX).score).toBe(73);
    expect(scoreOf(play(4, 4, 4), puzzle, MAX).score).toBe(40);
  });
  it("clears with any word found and is Knocked off only with none", () => {
    expect(resultOf(play(4, 4, 4), puzzle, MAX)).toMatchObject({ outcome: "won", score: 40 });
    expect(resultOf(play(1, 4, 0), puzzle, MAX)).toMatchObject({ outcome: "won", score: 47 });
    expect(resultOf(play(3, 4, 0), puzzle, MAX)).toMatchObject({ outcome: "won", score: 33, scoreLabel: "100/300 points" });
    expect(resultOf(play(4, 0, 0), puzzle, MAX)).toMatchObject({ outcome: "won", score: 13 });
    expect(resultOf(play(0, 0, 0), puzzle, MAX)).toMatchObject({ outcome: "lost", tries: 12, score: 0, perfect: false });
  });
  it("shares one row per word, a sad cat on a word that got away, and no answer or guess", () => {
    const won = resultOf(play(1, 3, 0), puzzle, MAX);
    expect(won).toMatchObject({ outcome: "won", tries: 8, score: 53, perfect: false });
    expect(won.shareBody).toBe("🟪\n⬛⬛🟪\n⬛⬛⬛⬛ 😿");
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

describe("level library", () => {
  const files = import.meta.glob<{ game: string; levels: { id: string; name: string; puzzle: unknown }[] }>("../../../content/levels/common-thread.json", {
    eager: true,
    import: "default",
  });
  const levels = Object.values(files).flatMap((f) => f.levels);
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "common-thread").map((p) => p.puzzle));
  const clueSet = (r: Round) => r.clues.map(normalize).sort().join("|");

  it("has three named levels for this game, l1 to l3", () => {
    expect(Object.values(files).map((f) => f.game)).toEqual(["common-thread"]);
    expect(levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    expect(levels.map((l) => l.name.trim().length > 0)).toEqual([true, true, true]);
  });
  it.each(levels)("$name passes parsePuzzle", ({ puzzle }) => {
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });
  it("shares no word or clue set with the queue or with each other", () => {
    const rounds = [...queued, ...levels.map((l) => parsePuzzle(l.puzzle))].flatMap((p) => p.rounds);
    expect(new Set(rounds.map((r) => normalize(r.answer))).size).toBe(rounds.length);
    expect(new Set(rounds.map(clueSet)).size).toBe(rounds.length);
  });
});
