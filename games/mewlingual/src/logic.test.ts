import { describe, expect, it } from "vitest";
import library from "../../../content/levels/mewlingual.json";
import pkg from "../package.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import { DEMO_PUZZLE } from "./demo-puzzle";
import {
  answerOf,
  catTokens,
  catWords,
  check,
  checkBlocker,
  CHECKS,
  clearLine,
  english,
  grammarNotes,
  insertTile,
  isValidPuzzle,
  linePoints,
  marks,
  MAX_POINTS,
  moveTile,
  newState,
  points,
  type Puzzle,
  removeTile,
  restoreState,
  resultOf,
  type State,
  statusOf,
  trayTiles,
} from "./logic";

const level = (i: number) => parsePuzzle(library.levels[i]!.puzzle);
const P: Puzzle = level(0);

/** Fill each open line with `lines(t)` and check. */
function checkWith(p: Puzzle, s: State, lines: (t: number) => string[]): State {
  return check(p, { ...s, lines: s.lines.map((l, t) => (s.checks.some((c) => c[t]!.join() === answerOf(p, t).join()) ? l : lines(t))) });
}
const right = (p: Puzzle) => (t: number) => answerOf(p, t);
const wrong = (p: Puzzle) => (t: number) => [...answerOf(p, t)].reverse();

describe("the language", () => {
  const p: Puzzle = {
    words: [
      { kind: "noun", cat: "nyap", en: "dog", plural: "dogs" },
      { kind: "noun", cat: "mau", en: "mouse", plural: "mice" },
      { kind: "verb", cat: "hask", en: "chase", s: "chases", past: "chased", object: true },
      { kind: "verb", cat: "zuu", en: "sleep", s: "sleeps", past: "slept", object: false },
      { kind: "adj", cat: "grah", en: "big" },
    ],
    grammar: { order: "VOS", adjective: "after", plural: "ka", past: "sh", subject: "ow", object: null, not: "mrr", notSide: "after", my: "mi", mySide: "before" },
    examples: [],
    targets: [],
    decoys: [],
  };

  it("writes the cat line from the meaning", () => {
    const s = { subject: { noun: "nyap", plural: true, adj: "grah", my: true }, verb: "hask", object: { noun: "mau" }, past: true, not: true };
    expect(catTokens(p.grammar, s)).toEqual(["hask", "-sh", "mrr", "mau", "mi", "nyap", "-ka", "-ow", "grah"]);
    expect(catWords(catTokens(p.grammar, s))).toEqual(["hask-sh", "mrr", "mau", "mi", "nyap-ka-ow", "grah"]);
    expect(english(p, s)).toBe("My big dogs did not chase the mouse.");
  });

  it("writes English agreement and tense", () => {
    expect(english(p, { subject: { noun: "nyap" }, verb: "zuu" })).toBe("The dog sleeps.");
    expect(english(p, { subject: { noun: "mau", plural: true }, verb: "zuu" })).toBe("The mice sleep.");
    expect(english(p, { subject: { noun: "nyap" }, verb: "zuu", not: true })).toBe("The dog does not sleep.");
    expect(english(p, { subject: { noun: "nyap", plural: true }, verb: "zuu", not: true })).toBe("The dogs do not sleep.");
    expect(english(p, { subject: { noun: "nyap" }, verb: "hask", object: { noun: "mau", plural: true }, past: true })).toBe("The dog chased the mice.");
  });

  it("drops the object slot for verbs without one", () => {
    expect(catTokens(p.grammar, { subject: { noun: "nyap" }, verb: "zuu" })).toEqual(["zuu", "nyap", "-ow"]);
  });

  it("explains its grammar for the review", () => {
    expect(grammarNotes(p)[0]).toBe("Word order: the action, then who it's done to, then who does it.");
    expect(grammarNotes(p).join(" ")).toContain("-ow marks who does it.");
  });
});

describe("puzzle validation", () => {
  it.each(library.levels)("accepts level $id", ({ puzzle }) => expect(isValidPuzzle(puzzle)).toBe(true));
  it("accepts the demo puzzle", () => expect(isValidPuzzle(DEMO_PUZZLE)).toBe(true));

  const bad: [string, (p: Puzzle) => unknown][] = [
    ["not an object", () => "nope"],
    ["three targets", (p) => ({ ...p, targets: p.targets.slice(0, 3) })],
    ["too few examples", (p) => ({ ...p, examples: p.examples.slice(0, 4) })],
    ["an unknown verb", (p) => ({ ...p, targets: [{ ...p.targets[0]!, verb: "zzz" }, ...p.targets.slice(1)] })],
    ["a noun used as a verb", (p) => ({ ...p, targets: [{ ...p.targets[0]!, verb: p.words[0]!.cat }, ...p.targets.slice(1)] })],
    ["a capitalised root", (p) => ({ ...p, words: [{ ...p.words[0]!, cat: "Nyap" }, ...p.words.slice(1)] })],
    ["a root shared with not", (p) => ({ ...p, grammar: { ...p.grammar, not: p.words[0]!.cat } })],
    ["two equal endings", (p) => ({ ...p, grammar: { ...p.grammar, past: p.grammar.plural } })],
    ["an unknown order", (p) => ({ ...p, grammar: { ...p.grammar, order: "SVX" } })],
    ["a decoy in an answer", (p) => ({ ...p, decoys: [answerOf(p, 0)[0]!, "-zz"] })],
    ["a duplicate sentence", (p) => ({ ...p, targets: [p.examples[0]!, ...p.targets.slice(1)] })],
    ["a noun whose plural is its singular", (p) => ({ ...p, words: [{ ...p.words[0]!, plural: (p.words[0] as { en: string }).en }, ...p.words.slice(1)] })],
    ["a transitive verb with no object", (p) => ({ ...p, targets: [{ ...p.targets.find((t) => t.object)!, object: undefined }, ...p.targets.slice(1)] })],
  ];
  it.each(bad)("rejects %s", (_, make) => {
    expect(isValidPuzzle(make(structuredClone(P)))).toBe(false);
    expect(() => parsePuzzle(make(structuredClone(P)))).toThrow();
  });
});

describe("content gate", () => {
  it.each(library.levels)("level $id passes", ({ puzzle }) => expect(qualityProblems(parsePuzzle(puzzle))).toEqual([]));
  it("the demo puzzle passes", () => expect(qualityProblems(DEMO_PUZZLE)).toEqual([]));

  it("refuses English word order", () => {
    const p = structuredClone(P);
    p.grammar.order = "SVO";
    expect(qualityProblems(p)).toContain("word order must differ from English (not SVO)");
  });

  it("refuses a target word seen in fewer than two examples", () => {
    const p = structuredClone(P);
    const tile = answerOf(p, 0).find((t) => !t.startsWith("-"))!;
    p.examples = p.examples.filter((e) => !catTokens(p.grammar, e).includes(tile)).concat(p.examples.filter((e) => catTokens(p.grammar, e).includes(tile)).slice(0, 1));
    while (p.examples.length < 5) p.examples.push(p.examples[0]!);
    expect(qualityProblems(p).join("\n")).toMatch(new RegExp(`${tile} is in 1 example`));
  });

  it("refuses two words that always turn up together", () => {
    const p = level(2);
    p.examples = p.examples.slice(0, 5);
    expect(qualityProblems(p).length).toBeGreaterThan(0);
  });

  it("keys a puzzle by its translations and its language", () => {
    const k = contentKeys(P);
    expect(k.answer.split(" / ")).toHaveLength(4);
    expect(k.options[0]).toContain(P.grammar.order);
    expect(contentKeys(level(1)).options).not.toEqual(k.options);
  });
});

describe("building lines", () => {
  const tray = trayTiles(P);

  it("has a tray of answer tiles and decoys, words first, never in answer order", () => {
    for (let t = 0; t < 4; t++) for (const tile of answerOf(P, t)) expect(tray).toContain(tile);
    for (const d of P.decoys) expect(tray).toContain(d);
    const firstEnding = tray.findIndex((t) => t.startsWith("-"));
    expect(tray.slice(firstEnding).every((t) => t.startsWith("-"))).toBe(true);
  });

  it("inserts, moves and removes tiles for free", () => {
    let s = newState();
    s = insertTile(P, s, 0, 0, tray[0]!);
    s = insertTile(P, s, 0, 0, tray[1]!);
    expect(s.lines[0]).toEqual([tray[1], tray[0]]);
    s = moveTile(P, s, 0, 0, 0, 2);
    expect(s.lines[0]).toEqual([tray[0], tray[1]]);
    s = moveTile(P, s, 0, 1, 2, 0);
    expect(s.lines[0]).toEqual([tray[0]]);
    expect(s.lines[2]).toEqual([tray[1]]);
    s = removeTile(P, s, 2, 0);
    expect(s.lines[2]).toEqual([]);
    s = clearLine(P, s, 0);
    expect(s.lines[0]).toEqual([]);
    expect(s.checks).toEqual([]);
  });

  it("refuses tiles that aren't in the tray", () => {
    const s = newState();
    expect(insertTile(P, s, 0, 0, "nope")).toBe(s);
  });

  it("doesn't mutate the state it was given", () => {
    const s = newState();
    const before = JSON.stringify(s);
    insertTile(P, s, 1, 0, tray[0]!);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe("checks and scoring", () => {
  it("needs every open line filled and something changed", () => {
    let s = newState();
    expect(checkBlocker(P, s)).toBe("empty");
    s = checkWith(P, s, wrong(P));
    expect(s.checks).toHaveLength(1);
    expect(checkBlocker(P, s)).toBe("unchanged");
    expect(check(P, s)).toBe(s);
  });

  it("scores 3, 2 or 1 per line by the check that got it right", () => {
    let s = newState();
    s = checkWith(P, s, (t) => (t === 0 ? answerOf(P, t) : wrong(P)(t)));
    s = checkWith(P, s, (t) => (t === 1 ? answerOf(P, t) : [...wrong(P)(t), answerOf(P, t)[0]!]));
    s = checkWith(P, s, (t) => (t === 2 ? answerOf(P, t) : wrong(P)(t)));
    expect([0, 1, 2, 3].map((t) => linePoints(P, s, t))).toEqual([3, 2, 1, 0]);
    expect(points(P, s)).toBe(6);
    expect(statusOf(P, s)).toBe("won");
    const r = resultOf(P, s)!;
    expect(r).toMatchObject({ outcome: "won", tries: 3, scoreLabel: "6/12 points", score: 60, perfect: false });
    expect(marks(P, s)).toEqual([[true], [false, true], [false, false, true], [false, false, false]]);
  });

  it("locks a right line", () => {
    let s = checkWith(P, newState(), (t) => (t === 0 ? answerOf(P, t) : wrong(P)(t)));
    expect(insertTile(P, s, 0, 0, trayTiles(P)[0]!)).toBe(s);
    s = insertTile(P, s, 1, 0, trayTiles(P)[0]!);
    expect(s.lines[1]![0]).toBe(trayTiles(P)[0]);
  });

  it("is Purrfect with every line right on the first check", () => {
    const s = checkWith(P, newState(), right(P));
    expect(statusOf(P, s)).toBe("won");
    expect(resultOf(P, s)).toMatchObject({ outcome: "won", tries: 1, scoreLabel: "12/12 points", score: 100, perfect: true });
  });

  it("is Great at 11 and at 9 points", () => {
    let s = checkWith(P, newState(), (t) => (t < 3 ? answerOf(P, t) : wrong(P)(t)));
    s = checkWith(P, s, right(P));
    expect(resultOf(P, s)).toMatchObject({ scoreLabel: "11/12 points", score: 93 });
    let g = checkWith(P, newState(), (t) => (t < 2 ? answerOf(P, t) : wrong(P)(t)));
    g = checkWith(P, g, (t) => (t === 2 ? answerOf(P, t) : [...wrong(P)(t), "x"]));
    g = checkWith(P, g, right(P));
    expect(resultOf(P, g)).toMatchObject({ scoreLabel: "9/12 points", score: 80 });
  });

  it("clears with any line right once the checks run out", () => {
    let s = checkWith(P, newState(), (t) => (t === 0 ? answerOf(P, t) : wrong(P)(t)));
    s = checkWith(P, s, (t) => [...wrong(P)(t), answerOf(P, t)[0]!]);
    expect(statusOf(P, s)).toBe("playing");
    s = checkWith(P, s, (t) => (t === 1 ? answerOf(P, t) : [answerOf(P, t)[0]!]));
    expect(s.checks).toHaveLength(CHECKS);
    expect(statusOf(P, s)).toBe("won");
    expect(resultOf(P, s)).toMatchObject({ outcome: "won", tries: 3, scoreLabel: "4/12 points", score: 40, perfect: false });
  });

  it("is Knocked off, scoring 0, with no line right", () => {
    let s = checkWith(P, newState(), wrong(P));
    s = checkWith(P, s, (t) => [...wrong(P)(t), answerOf(P, t)[0]!]);
    s = checkWith(P, s, (t) => [answerOf(P, t)[0]!]);
    expect(statusOf(P, s)).toBe("lost");
    expect(resultOf(P, s)).toMatchObject({ outcome: "lost", tries: 3, scoreLabel: "0/12 points", score: 0, perfect: false });
  });

  it("shares marks only: no tiles, words or translations", () => {
    let s = checkWith(P, newState(), wrong(P));
    s = checkWith(P, s, right(P));
    const r = resultOf(P, s)!;
    expect(r.shareBody.length).toBeLessThanOrEqual(600);
    expect(r.shareBody.split("\n")).toHaveLength(5);
    for (const tile of trayTiles(P)) expect(r.shareBody).not.toContain(tile.replace("-", ""));
    for (const t of P.targets) expect(r.shareBody).not.toContain(english(P, t));
    expect(r.scoreLabel!.length).toBeLessThanOrEqual(80);
    expect(MAX_POINTS).toBe(12);
  });

  it("uses the package's maxTries", () => expect(pkg.purrhaps.maxTries).toBe(CHECKS));
});

describe("restoreState", () => {
  it.each([null, 3, "x", [], { lines: 5 }, { lines: [[1, 2]], checks: "no" }])("sanitizes %j", (junk) => {
    const s = restoreState(junk, P);
    expect(s.lines).toHaveLength(4);
    expect(s.checks).toEqual([]);
  });

  it("keeps good tiles, drops unknown ones and caps checks", () => {
    const tile = trayTiles(P)[0]!;
    const s = restoreState({ lines: [[tile, "evil"], [], [], []], checks: [[[tile]], [[tile]], [[tile]], [[tile]], [[tile]]] }, P);
    expect(s.lines[0]).toEqual([tile]);
    expect(s.checks).toHaveLength(CHECKS);
    expect(s.checks[0]).toEqual([[tile], [], [], []]);
  });

  it("round-trips a real game", () => {
    const s = checkWith(P, newState(), wrong(P));
    expect(restoreState(JSON.parse(JSON.stringify(s)), P)).toEqual(s);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "mewlingual").map((p) => [file, p.puzzle] as const));
  // New games join the queue through the mewtex-daily skill; until then there is nothing to check.
  it.each(mine.length ? mine : [["(none scheduled yet)", null] as const])("%s is a fair puzzle", (_, puzzle) => {
    if (puzzle === null) return;
    expect(isValidPuzzle(puzzle)).toBe(true);
    expect(qualityProblems(parsePuzzle(puzzle))).toEqual([]);
  });
});
