import { describe, expect, it } from "vitest";
import CANDIDATES from "./candidates.json";
import { isCorrect, isValidPuzzle, type Move, play, type Puzzle, refusal, restoreState, resultOf, scoreFor, type State, statusOf } from "./logic";

const MAX = 6;

const PUZZLE: Puzzle = {
  answer: "Marie Curie",
  accept: ["Marie Curie", "Maria Skłodowska"],
  description: "Polish-born French physicist and chemist (1867–1934)",
  fields: [
    { label: "Born", value: "7 November 1867" },
    { label: "Birthplace", value: "Warsaw" },
    { label: "Field", value: "physics, chemistry" },
    { label: "Award", value: "Nobel Prize in Physics" },
    { label: "Spouse", value: "Pierre Curie" },
  ],
  source: { item: "Q7186" },
};

function run(...moves: Move[]): State {
  let s: State = { moves: [] };
  for (const m of moves) {
    const next = play(s, PUZZLE, MAX, m);
    if (!next) throw new Error(`refused ${JSON.stringify(m)}`);
    s = next;
  }
  return s;
}

const peek = (field: number): Move => ({ kind: "peek", field });
const pounce = (name: string): Move => ({ kind: "pounce", name });

describe("isValidPuzzle", () => {
  it("accepts a well-formed fact file", () => {
    expect(isValidPuzzle(PUZZLE)).toBe(true);
  });

  it("rejects malformed files", () => {
    expect(isValidPuzzle(null)).toBe(false);
    expect(isValidPuzzle({ ...PUZZLE, accept: ["Pierre Curie"] })).toBe(false);
    expect(isValidPuzzle({ ...PUZZLE, fields: PUZZLE.fields.slice(0, 3) })).toBe(false);
    expect(isValidPuzzle({ ...PUZZLE, fields: [...PUZZLE.fields, { label: "Died", value: 1934 }] })).toBe(false);
    expect(isValidPuzzle({ ...PUZZLE, source: { item: "curie" } })).toBe(false);
    expect(isValidPuzzle({ ...PUZZLE, answer: "" })).toBe(false);
  });
});

describe("moves", () => {
  it("accepts any accepted name, ignoring case and accents", () => {
    expect(isCorrect(PUZZLE, "marie CURIE")).toBe(true);
    expect(isCorrect(PUZZLE, "Maria Sklodowska")).toBe(true);
    expect(isCorrect(PUZZLE, "Pierre Curie")).toBe(false);
  });

  it("never peeks the same row twice or out of range", () => {
    const s = run(peek(0));
    expect(refusal(s, PUZZLE, MAX, peek(0))).toBe("peeked");
    expect(refusal(s, PUZZLE, MAX, peek(5))).toBe("invalid");
    expect(refusal(s, PUZZLE, MAX, peek(1.5))).toBe("invalid");
  });

  it("refuses a repeated pounce without costing a life", () => {
    const s = run(pounce("Pierre Curie"));
    expect(refusal(s, PUZZLE, MAX, pounce("pierre curie"))).toBe("repeat");
  });

  it("saves the last life for a pounce", () => {
    const s = run(peek(0), peek(1), peek(2), pounce("A"), pounce("B"));
    expect(refusal(s, PUZZLE, MAX, peek(3))).toBe("last-life");
    expect(refusal(s, PUZZLE, MAX, pounce("C"))).toBeNull();
  });

  it("does not mutate the state it is given", () => {
    const s = run(peek(0));
    play(s, PUZZLE, MAX, peek(1));
    expect(s.moves).toHaveLength(1);
  });

  it("wins on a correct pounce and loses when out of lives", () => {
    expect(statusOf(run(peek(1), pounce("Marie Curie")), PUZZLE, MAX)).toBe("won");
    const lost = run(...["A", "B", "C", "D", "E", "F"].map(pounce));
    expect(statusOf(lost, PUZZLE, MAX)).toBe("lost");
    expect(refusal(lost, PUZZLE, MAX, pounce("Marie Curie"))).toBe("over");
  });
});

describe("scoreFor", () => {
  it("is 100 up to one life spent, then steps down evenly to 40 on the last life", () => {
    expect([0, 1, 2, 3, 4, 5].map((spent) => scoreFor(spent, 6))).toEqual([100, 100, 85, 70, 55, 40]);
    expect(scoreFor(8, 9)).toBe(40);
  });
});

describe("resultOf", () => {
  it("is Purrfect with no peek or one peek", () => {
    expect(resultOf(run(pounce("Marie Curie")), PUZZLE, MAX)).toMatchObject({
      outcome: "won",
      tries: 1,
      score: 100,
      perfect: true,
      scoreLabel: "Pounced blind · Purrfect!",
    });
    expect(resultOf(run(peek(1), pounce("marie curie")), PUZZLE, MAX)).toMatchObject({
      tries: 2,
      score: 100,
      perfect: true,
      scoreLabel: "Pounced after 1 peek · Purrfect!",
    });
  });

  it("steps down for every peek and miss past the first", () => {
    const two = resultOf(run(peek(0), peek(1), pounce("Marie Curie")), PUZZLE, MAX);
    expect(two).toMatchObject({ score: 85, perfect: false, scoreLabel: "Pounced after 2 peeks" });
    const miss = resultOf(run(pounce("Lise Meitner"), pounce("Marie Curie")), PUZZLE, MAX);
    expect(miss).toMatchObject({ tries: 2, score: 100, perfect: true, scoreLabel: "Pounced blind, 1 miss · Purrfect!" });
    const slow = resultOf(run(peek(0), peek(1), pounce("A"), pounce("B"), pounce("Marie Curie")), PUZZLE, MAX);
    expect(slow).toMatchObject({ tries: 5, score: 55, scoreLabel: "Pounced after 2 peeks, 2 misses" });
  });

  it("still counts a win on the last life as cleared", () => {
    const s = run(peek(0), peek(1), peek(2), pounce("A"), pounce("B"), pounce("Marie Curie"));
    const r = resultOf(s, PUZZLE, MAX);
    expect(r).toMatchObject({ outcome: "won", tries: 6, score: 40, perfect: false });
    expect(r.shareBody).toBe("👀👀👀⬛⬛🟪\n😼🐾");
  });

  it("scores a loss as zero", () => {
    const s = run(peek(0), ...["A", "B", "C", "D", "E"].map(pounce));
    expect(resultOf(s, PUZZLE, MAX).shareBody).toBe("👀⬛⬛⬛⬛⬛\n😿");
    expect(resultOf(s, PUZZLE, MAX)).toMatchObject({
      outcome: "lost",
      tries: 6,
      score: 0,
      perfect: false,
      scoreLabel: "Curiosity killed the cat",
    });
  });

  it("shares the trail of moves without names or facts", () => {
    const r = resultOf(run(peek(3), pounce("Pierre Curie"), peek(1), pounce("Marie Curie")), PUZZLE, MAX);
    expect(r.shareBody).toBe("👀⬛👀🟪\n😼🐾🐾🐾");
    expect(r.shareBody).not.toMatch(/Curie|Warsaw|Nobel/);
    expect(r.scoreLabel).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe("restoreState", () => {
  it("replays saved moves under the rules", () => {
    const saved = {
      moves: [
        { kind: "peek", field: 2 },
        { kind: "peek", field: 2 },
        { kind: "peek", field: 99 },
        { kind: "pounce", name: "Pierre Curie" },
        { kind: "pounce", name: "pierre curie" },
        { kind: "nap" },
        null,
        { kind: "pounce", name: "Marie Curie" },
        { kind: "peek", field: 0 },
      ],
    };
    expect(restoreState(saved, PUZZLE, MAX).moves).toEqual([peek(2), pounce("Pierre Curie"), pounce("Marie Curie")]);
  });

  it("starts fresh from junk", () => {
    expect(restoreState(null, PUZZLE, MAX)).toEqual({ moves: [] });
    expect(restoreState({ moves: "lots" }, PUZZLE, MAX)).toEqual({ moves: [] });
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "curiosity").map((p) => [file, p] as const));

  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));

  it.each(mine)("%s is a valid fact file with a source for every row", (_, day) => {
    expect(isValidPuzzle(day.puzzle)).toBe(true);
    const p = day.puzzle as Puzzle & { fields: { sources?: string[] }[] };
    for (const f of p.fields) expect(f.sources?.length).toBeGreaterThan(0);
    expect(new Set(p.fields.map((f) => f.label)).size).toBe(p.fields.length);
  });

  it.each(mine)("%s never spells the answer out in a row", (_, day) => {
    const p = day.puzzle as Puzzle;
    const names = p.accept.flatMap((a) => a.toLowerCase().split(/\s+/)).filter((w) => w.length > 3);
    for (const f of p.fields) for (const w of names) expect(f.value.toLowerCase()).not.toContain(w);
  });

  it.each(mine)("%s answer is offered by the autocomplete", (_, day) => {
    expect(CANDIDATES.names).toContain((day.puzzle as Puzzle).answer);
  });
});
