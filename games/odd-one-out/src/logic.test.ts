import { findRepeats, normalizeKey } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import { count, MARKS, marks, restoreState, review, summarize } from "./logic";
import { GAME_ID, playtestLevels, queuedPuzzles } from "./playtest";

const PUZZLE = parsePuzzle({
  "rounds": [
    {
      "choices": [
        "Fennec",
        "Ocelot",
        "Lynx",
        "Serval"
      ],
      "odd": "Fennec",
      "connection": "Wild cats",
      "why": "The other three are wild cats. A fennec is a fox."
    },
    {
      "choices": [
        "September",
        "April",
        "August",
        "June"
      ],
      "odd": "August",
      "connection": "Months with 30 days",
      "why": "The other months have 30 days. August has 31."
    },
    {
      "choices": [
        "Copenhagen",
        "Bergen",
        "Stockholm",
        "Oslo"
      ],
      "odd": "Bergen",
      "connection": "Scandinavian capitals",
      "why": "The other three are the capitals of Norway, Sweden and Denmark. Bergen is a Norwegian port."
    },
    {
      "choices": [
        "Ag",
        "Fe",
        "Cu",
        "Au"
      ],
      "odd": "Fe",
      "connection": "Group 11 elements",
      "why": "Gold, silver and copper are in group 11 of the periodic table. Iron is in group 8."
    },
    {
      "choices": [
        "Civic",
        "Level",
        "Rotorcraft",
        "Radar"
      ],
      "odd": "Rotorcraft",
      "connection": "Palindromes",
      "why": "The other words read the same backwards."
    },
    {
      "choices": [
        "Ceres",
        "Triton",
        "Pluto",
        "Eris"
      ],
      "odd": "Triton",
      "connection": "Dwarf planets",
      "why": "The other three are dwarf planets. Triton is a moon of Neptune."
    }
  ]
});
const rounds = () => PUZZLE.rounds;

const ANSWERS = ["Fennec", "August", "Bergen", "Fe", "Rotorcraft", "Triton"];
const wrongPick = (i: number) => rounds()[i]!.choices.find((c) => c !== ANSWERS[i])!;
/** Catch the misfit in the first `hits` rounds and miss the rest. */
const play = (hits: number) => ANSWERS.map((odd, i) => (i < hits ? odd : wrongPick(i)));

describe("parsePuzzle", () => {
  it("rejects rounds without exactly one misfit among four distinct choices", () => {
    const [first, ...rest] = PUZZLE.rounds;
    expect(() => parsePuzzle({ rounds: rest })).toThrow(/exactly 6/);
    expect(() => parsePuzzle({ rounds: [{ ...first, odd: "Tiger" }, ...rest] })).toThrow(/one of the choices/);
    expect(() => parsePuzzle({ rounds: [{ ...first, choices: ["Lynx", "Lynx", "Fennec", "Serval"] }, ...rest] })).toThrow(/distinct/);
    expect(() => parsePuzzle({ seed: 6 })).toThrow();
  });

  it("keys content by the misfits and every choice", () => {
    expect(contentKeys(PUZZLE).answer).toBe("Fennec / August / Bergen / Fe / Rotorcraft / Triton");
    expect(contentKeys(PUZZLE).options).toHaveLength(24);
  });
});

describe("rounds", () => {
  it("offers four distinct items with exactly one odd one out", () => {
    for (const round of rounds()) {
      expect(new Set(round.choices).size).toBe(4);
      expect(round.choices.filter((c) => c === round.odd)).toHaveLength(1);
    }
    expect(rounds().map((r) => r.odd)).toEqual(ANSWERS);
  });

  it("states checkable connections correctly", () => {
    const find = (connection: string) => rounds().find((r) => r.connection === connection)!;
    const days = (month: string) => new Date(Date.UTC(2027, new Date(`${month} 1, 2027`).getMonth() + 1, 0)).getUTCDate();
    const months = find("Months with 30 days");
    expect(months.choices.map((m) => [m, days(m) === 30])).toEqual(months.choices.map((m) => [m, m !== months.odd]));
    const palindromes = find("Palindromes");
    const isPalindrome = (w: string) => w.toLowerCase() === [...w.toLowerCase()].reverse().join("");
    expect(palindromes.choices.map((w) => [w, isPalindrome(w)])).toEqual(palindromes.choices.map((w) => [w, w !== palindromes.odd]));
  });
});

describe("marks", () => {
  it("scores picks independently of shuffled positions and rejects foreign choices", () => {
    expect(marks(PUZZLE, ["Fennec", "June", "Bergen"])).toEqual([true, false, true]);
    expect(() => marks(PUZZLE, ["August"])).toThrow();
    expect(() => marks(PUZZLE, [...ANSWERS, "Fennec"])).toThrow();
  });
});

describe("restoreState", () => {
  it("starts fresh without saved state and rejects inconsistent saves", () => {
    expect(restoreState(PUZZLE, null)).toEqual({ picks: [], revealed: false });
    expect(restoreState(PUZZLE, { picks: ["Fennec"], revealed: true })).toEqual({ picks: ["Fennec"], revealed: true });
    expect(() => restoreState(PUZZLE, { picks: [], revealed: true })).toThrow();
    expect(() => restoreState(PUZZLE, { picks: ANSWERS, revealed: false })).toThrow();
    expect(() => restoreState(PUZZLE, { picks: ["Nope"], revealed: true })).toThrow();
  });
});

describe("summarize", () => {
  it.each([
    [6, "won", 100, true],
    [5, "won", 83, false],
    [4, "won", 67, false],
    [3, "lost", 50, false],
    [0, "lost", 0, false],
  ] as const)("%i caught: %s with score %i", (hits, outcome, score, perfect) => {
    const s = summarize(PUZZLE, play(hits));
    expect(s).toMatchObject({ points: hits, outcome, score, perfect, scoreLabel: `${hits}/${count} misfits caught` });
  });

  it("shares one spoiler-free mark per round", () => {
    const { shareBody } = summarize(PUZZLE, play(4));
    expect(shareBody).toBe(`${MARKS.caught.repeat(4)}${MARKS.missed.repeat(2)}`);
    for (const round of rounds()) for (const item of round.choices) expect(shareBody).not.toContain(item);
  });

  it("refuses an unfinished game", () => {
    expect(() => summarize(PUZZLE, ANSWERS.slice(0, 5))).toThrow();
  });
});

describe("review", () => {
  it("lists every played round with the pick, the misfit and the connection", () => {
    const rows = review(PUZZLE, play(5));
    expect(rows).toHaveLength(count);
    expect(rows[0]).toMatchObject({ pick: "Fennec", odd: "Fennec", caught: true, connection: "Wild cats" });
    expect(rows[5]).toMatchObject({ pick: wrongPick(5), odd: "Triton", caught: false, connection: "Dwarf planets" });
    expect(rows[5]!.choices).toEqual(rounds()[5]!.choices);
  });
});

describe("playtest levels", () => {
  const levels = playtestLevels();
  const round = (level: string, connection: string) =>
    levels.find((l) => l.name === level)!.puzzle.rounds.find((r) => r.connection === connection)!;

  it("are three levels from approachable to hard, each a valid puzzle", () => {
    expect(levels.map((l) => l.name)).toEqual(["Approachable", "Typical", "Hard"]);
    for (const { puzzle } of levels) {
      expect(parsePuzzle(puzzle)).toEqual(puzzle);
      for (const r of puzzle.rounds) expect(r.choices.filter((c) => c === r.odd)).toHaveLength(1);
    }
  });

  it("states checkable connections correctly", () => {
    const cat = round("Typical", "Hide the word CAT");
    expect(cat.choices.map((w) => [w, w.toLowerCase().includes("cat")])).toEqual(cat.choices.map((w) => [w, w !== cat.odd]));
    const primes = round("Typical", "Prime numbers");
    const isPrime = (n: number) => n > 1 && Array.from({ length: n - 2 }, (_, k) => k + 2).every((k) => n % k !== 0);
    expect(primes.choices.map((n) => [n, isPrime(Number(n))])).toEqual(primes.choices.map((n) => [n, n !== primes.odd]));
    expect(87).toBe(3 * 29);
  });

  it("could each be promoted to a real day: no answer or item is reused from the queue or another level", () => {
    const queued = queuedPuzzles();
    const keyed = [...queued, ...levels.map((l) => l.puzzle)].map((puzzle, i) => ({
      puzzleNumber: i + 1, slot: 1, game: GAME_ID, keys: contentKeys(puzzle),
    }));
    expect(findRepeats(keyed)).toEqual([]);
    const items = [...queued, ...levels.map((l) => l.puzzle)].flatMap((p) => p.rounds.flatMap((r) => r.choices)).map(normalizeKey);
    expect(items.filter((item, i) => items.indexOf(item) !== i)).toEqual([]);
  });
});
