import { describe, expect, it } from "vitest";
import levels from "../../../content/levels/tailtuck.json";
import pkg from "../package.json";
import { contentKeys, parsePuzzle, type Puzzle, puzzleProblems } from "./content";
import {
  boardOf,
  check,
  LIVES,
  livesLeft,
  MAX_CHECKS,
  refusalOf,
  restoreState,
  resultOf,
  type State,
  statusOf,
  themeShown,
} from "./logic";
import { crossesGap, lettersOf, type Span } from "./text";

const LEVELS = levels.levels.map((l) => parsePuzzle(l.puzzle));
const P: Puzzle = LEVELS[0]!;
const board = boardOf(P);

/** Where a hidden word sits, by word. */
const spanOf = (word: string): Span => board.hidden.find((h) => h.word === word)!.span;
/** A run that crosses a gap but is no hidden word. */
const MISSES: Span[] = (() => {
  const out: Span[] = [];
  for (let s = 0; out.length < 8; s++) {
    const span: Span = [s, s + 5];
    if (crossesGap(board.letters, span) && !board.hidden.some((h) => h.span[0] < span[1] && span[0] < h.span[1])) out.push(span);
  }
  return out;
})();
const play = (spans: Span[]): State => spans.reduce<State>((s, span) => check(s, span), { checks: [] });

describe("letters", () => {
  it("skips spaces and punctuation and keeps apostrophes inside a word", () => {
    const l = lettersOf("Well, I'm bored.");
    expect(l.chars).toBe("wellimbored");
    expect(l.word).toEqual([0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 2]);
    expect(crossesGap(l, [2, 7])).toBe(true); // "ll, I'm b"
    expect(crossesGap(l, [6, 11])).toBe(false); // "bored"
  });
});

describe("puzzle validation", () => {
  it("accepts every level", () => {
    for (const l of levels.levels) expect(puzzleProblems(l.puzzle)).toEqual([]);
  });

  const bad: [string, (p: Puzzle) => unknown][] = [
    ["not an object", () => null],
    ["five hidden words", (p) => ({ ...p, hidden: p.hidden.slice(0, 5) })],
    ["a hidden word missing from the story", (p) => ({ ...p, hidden: [...p.hidden.slice(0, 5), "volga"] })],
    ["a hidden word inside one word", (p) => ({ ...p, story: `${p.story} Nile.`, hidden: p.hidden })],
    ["a hidden word too short", (p) => ({ ...p, hidden: [...p.hidden.slice(0, 5), "ran"] })],
    ["a hidden word not in the category list", (p) => ({ ...p, categoryList: p.categoryList.filter((c) => c !== "nile") })],
    ["another theme word in the story", (p) => ({ ...p, story: p.story.replace("never again", "never at the Rhine again") })],
    ["a story with digits", (p) => ({ ...p, story: `${p.story} 2 cats.` })],
    ["a story that is too short", (p) => ({ ...p, story: p.story.split(" ").slice(0, 30).join(" ") })],
    ["a story that names the theme", (p) => ({ ...p, story: `${p.story} The river rose.` })],
    ["a title that names the theme", (p) => ({ ...p, title: "River night" })],
    ["a short category list", (p) => ({ ...p, categoryList: p.hidden })],
  ];
  it.each(bad)("rejects %s", (_, make) => {
    expect(puzzleProblems(make(P)).length).toBeGreaterThan(0);
    expect(() => parsePuzzle(make(P))).toThrow();
  });

  it("keys a puzzle by its theme and six words", () => {
    const keys = contentKeys(P);
    expect(keys.answer).toBe("Rivers: congo indus nile rhone seine thames");
    expect([...keys.options].sort()).toEqual([...P.hidden].sort());
  });
});

describe("checks", () => {
  it("finds a hidden word and spends nothing", () => {
    const s = play([spanOf("thames")]);
    expect(livesLeft(s, board)).toBe(LIVES);
    expect(statusOf(s, board)).toBe("playing");
  });

  it("a wrong run costs a life", () => {
    expect(livesLeft(play([MISSES[0]!]), board)).toBe(LIVES - 1);
  });

  it("refuses runs that can't be a hidden word, for free", () => {
    const empty: State = { checks: [] };
    const t = spanOf("thames");
    expect(refusalOf([t[0], t[0] + 3], empty, board)).toBe("short");
    expect(refusalOf([t[0], t[0] + 9], empty, board)).toBe("long");
    expect(refusalOf([0, 1], empty, board)).toBe("short");
    // "radiator" is one word: no gap crossed.
    const r = board.letters.chars.indexOf("radiator");
    expect(refusalOf([r, r + 8], empty, board)).toBe("same-word");
    const found = play([t]);
    expect(refusalOf(t, found, board)).toBe("found");
    expect(refusalOf([t[0] + 1, t[1] + 1], found, board)).toBe("found");
    const missed = play([MISSES[0]!]);
    expect(refusalOf(MISSES[0]!, missed, board)).toBe("repeat");
  });

  it("shows the theme after three finds", () => {
    const words = board.hidden.map((h) => h.span);
    expect(themeShown(play(words.slice(0, 2)), board)).toBe(false);
    expect(themeShown(play(words.slice(0, 3)), board)).toBe(true);
  });
});

describe("status and scoring", () => {
  const words = () => board.hidden.map((h) => h.span);

  it("all six found is a perfect win", () => {
    const s = play(words());
    expect(statusOf(s, board)).toBe("won");
    const r = resultOf(s, board)!;
    expect(r).toMatchObject({ outcome: "won", score: 100, perfect: true, scoreLabel: "6/6 found", tries: 6 });
  });

  it("five found then four misses is a Great win", () => {
    const s = play([...words().slice(0, 5), ...MISSES.slice(0, 4)]);
    expect(resultOf(s, board)).toMatchObject({ outcome: "won", score: 83, perfect: false, scoreLabel: "5/6 found", tries: MAX_CHECKS });
  });

  it("four found is Good", () => {
    const s = play([...MISSES.slice(0, 3), ...words().slice(0, 4), MISSES[3]!]);
    expect(resultOf(s, board)).toMatchObject({ outcome: "won", score: 67, scoreLabel: "4/6 found" });
  });

  it("three found ends on the fourth miss, not before, and is Cleared", () => {
    const three = play([...words().slice(0, 3), ...MISSES.slice(0, 3)]);
    expect(statusOf(three, board)).toBe("playing");
    expect(resultOf(three, board)).toBeNull();
    const s = check(three, MISSES[3]!);
    expect(resultOf(s, board)).toMatchObject({ outcome: "won", score: 50, perfect: false, scoreLabel: "3/6 found" });
  });

  it("one find clears it; none is Knocked off with a score of 0", () => {
    expect(resultOf(play([words()[0]!, ...MISSES.slice(0, 4)]), board)).toMatchObject({ outcome: "won", score: 17, scoreLabel: "1/6 found" });
    expect(resultOf(play(MISSES.slice(0, 4)), board)).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "0/6 found" });
  });

  it("refuses every check once the hunt is over", () => {
    expect(refusalOf(MISSES[5]!, play(MISSES.slice(0, 4)), board)).toBe("over");
  });

  it("shares marks, never the words", () => {
    for (const s of [play(words()), play(MISSES.slice(0, 4)), play([...words().slice(0, 4), ...MISSES.slice(0, 4)])]) {
      const r = resultOf(s, board)!;
      expect(r.shareBody.length).toBeLessThanOrEqual(600);
      expect(r.scoreLabel!.length).toBeLessThanOrEqual(80);
      const text = r.shareBody.toLowerCase();
      for (const w of [...P.hidden, P.theme.toLowerCase(), P.title.toLowerCase()]) expect(text).not.toContain(w);
    }
  });
});

describe("restore", () => {
  it("keeps legal checks and drops junk", () => {
    const t = spanOf("thames");
    const s = restoreState({ checks: [t, "x", [1], [-1, 3], [0, 99999], t, [t[0], t[0] + 2], MISSES[0]] }, board);
    expect(s.checks).toEqual([t, MISSES[0]]);
  });

  it.each([null, undefined, 3, "x", { checks: "no" }, []])("starts fresh from %p", (saved) => {
    expect(restoreState(saved, board)).toEqual({ checks: [] });
  });

  it("stops at the end of the hunt", () => {
    const s = restoreState({ checks: MISSES.slice(0, 6) }, board);
    expect(s.checks.length).toBe(LIVES);
  });
});

describe("package", () => {
  it("allows every check the rules can need", () => {
    expect(pkg.purrhaps.maxTries).toBe(MAX_CHECKS);
  });
});

describe("levels", () => {
  it("has at least three levels with stable ids and no shared words", () => {
    expect(levels.game).toBe("tailtuck");
    expect(levels.levels.map((l) => l.id).slice(0, 3)).toEqual(["l1", "l2", "l3"]);
    const words = LEVELS.flatMap((p) => p.hidden);
    expect(new Set(words).size).toBe(words.length);
    expect(new Set(LEVELS.map((p) => p.theme)).size).toBe(LEVELS.length);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "tailtuck").map((p) => [file, p] as const));
  it("every scheduled puzzle is valid", () => {
    for (const [, day] of mine) expect(puzzleProblems(day.puzzle)).toEqual([]);
  });
});
