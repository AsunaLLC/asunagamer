import { describe, expect, it } from "vitest";
import { count, MARKS, marks, restoreState, review, rounds, summarize } from "./logic";

const ANSWERS = ["Fennec", "August", "Bergen", "Fe", "Rotorcraft", "Triton"];
const wrongPick = (i: number) => rounds(6)[i]!.choices.find((c) => c !== ANSWERS[i])!;
/** Catch the misfit in the first `hits` rounds and miss the rest. */
const play = (hits: number) => ANSWERS.map((odd, i) => (i < hits ? odd : wrongPick(i)));

describe("rounds", () => {
  it("offers four distinct items with exactly one odd one out", () => {
    for (const round of rounds(6)) {
      expect(new Set(round.choices).size).toBe(4);
      expect(round.choices.filter((c) => c === round.odd)).toHaveLength(1);
    }
    expect(rounds(6).map((r) => r.odd)).toEqual(ANSWERS);
  });

  it("states checkable connections correctly", () => {
    const find = (connection: string) => rounds(1).find((r) => r.connection === connection)!;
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
    expect(marks(6, ["Fennec", "June", "Bergen"])).toEqual([true, false, true]);
    expect(() => marks(6, ["August"])).toThrow();
    expect(() => marks(6, [...ANSWERS, "Fennec"])).toThrow();
  });

  it("still loads a pick of a retired choice, as a miss", () => {
    expect(marks(6, ["Fennec", "August", "Helsinki"])).toEqual([true, true, false]);
    expect(() => marks(6, ["Helsinki"])).toThrow();
  });
});

describe("restoreState", () => {
  it("starts fresh without saved state and rejects inconsistent saves", () => {
    expect(restoreState(6, null)).toEqual({ picks: [], revealed: false });
    expect(restoreState(6, { picks: ["Fennec"], revealed: true })).toEqual({ picks: ["Fennec"], revealed: true });
    expect(() => restoreState(6, { picks: [], revealed: true })).toThrow();
    expect(() => restoreState(6, { picks: ANSWERS, revealed: false })).toThrow();
    expect(() => restoreState(6, { picks: ["Nope"], revealed: true })).toThrow();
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
    const s = summarize(6, play(hits));
    expect(s).toMatchObject({ points: hits, outcome, score, perfect, scoreLabel: `${hits}/${count} misfits caught` });
  });

  it("shares one spoiler-free mark per round", () => {
    const { shareBody } = summarize(6, play(4));
    expect(shareBody).toBe(`${MARKS.caught.repeat(4)}${MARKS.missed.repeat(2)}`);
    for (const round of rounds(6)) for (const item of round.choices) expect(shareBody).not.toContain(item);
  });

  it("refuses an unfinished game", () => {
    expect(() => summarize(6, ANSWERS.slice(0, 5))).toThrow();
  });
});

describe("review", () => {
  it("lists every played round with the pick, the misfit and the connection", () => {
    const rows = review(6, play(5));
    expect(rows).toHaveLength(count);
    expect(rows[0]).toMatchObject({ pick: "Fennec", odd: "Fennec", caught: true, connection: "Wild cats" });
    expect(rows[5]).toMatchObject({ pick: wrongPick(5), odd: "Triton", caught: false, connection: "Dwarf planets" });
    expect(rows[5]!.choices).toEqual(rounds(6)[5]!.choices);
  });
});
