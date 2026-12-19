import { describe, expect, it } from "vitest";
import levels from "../../../content/levels/seesaw.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import {
  check,
  checkBlocker,
  emptySeating,
  greedySeating,
  lever,
  nearestSolution,
  place,
  type Puzzle,
  pushes,
  restoreState,
  resultOf,
  seatAt,
  seatNumber,
  solutions,
  type State,
  statusOf,
  tilt,
  tiltText,
  toSeating,
  unseat,
} from "./logic";

const MAX = 4;
const P: Puzzle = { weights: [4, 6, 6, 7, 11, 9] };
const BALANCED = [1, 3, 4, 0, 2, 5];
const fresh = (): State => ({ seats: emptySeating(), checks: [] });
const seated = (s: number[]): State => ({ seats: toSeating(s), checks: [] });

describe("seats", () => {
  it("numbers seats from the middle out, left side negative", () => {
    expect([0, 1, 2, 3, 4, 5].map(seatNumber)).toEqual([3, 2, 1, 1, 2, 3]);
    expect([0, 1, 2, 3, 4, 5].map(lever)).toEqual([-3, -2, -1, 1, 2, 3]);
    expect(seatAt("left", 3)).toBe(0);
    expect(seatAt("right", 1)).toBe(3);
  });
  it("a cat twice as far pushes twice as hard", () => {
    const p = { weights: [5, 5, 1, 1, 1] };
    expect(pushes(p, [null, null, 0, 1, null, null])).toEqual({ left: 5, right: 5 });
    expect(pushes(p, [null, 0, null, 1, null, null])).toEqual({ left: 10, right: 5 });
    expect(tilt(p, [null, 0, null, 1, null, null])).toBe(-5);
  });
  it("describes a tilt in words", () => {
    expect(tiltText(0)).toBe("Balanced");
    expect(tiltText(-6)).toBe("Tips left by 6");
    expect(tiltText(3)).toBe("Tips right by 3");
  });
});

describe("puzzle validation", () => {
  it("accepts every level", () => {
    for (const l of levels.levels) expect(() => parsePuzzle(l.puzzle)).not.toThrow();
  });
  it.each([
    null,
    {},
    { weights: [1, 2, 3, 4] },
    { weights: [1, 2, 3, 4, 5, 6, 7] },
    { weights: [1, 2, 3, 4, 0] },
    { weights: [1, 2, 3, 4, 13] },
    { weights: [1, 2, 3, 4, 2.5] },
    { weights: ["1", 2, 3, 4, 5] },
    // Can never balance: one cat outweighs everyone else even at seat 1 against seat 3s.
    { weights: [1, 1, 1, 1, 12] },
  ])("rejects %j", (raw) => expect(() => parsePuzzle(raw)).toThrow());
  it("finds every balanced seesaw, mirrors included", () => {
    expect(solutions(P)).toHaveLength(4);
    for (const s of solutions(P)) expect(tilt(P, toSeating(s))).toBe(0);
  });
  it("keys the answer and the cats, order-free", () => {
    const k = contentKeys(P);
    expect(k.options).toEqual(["4", "6", "6", "7", "9", "11"]);
    expect(contentKeys({ weights: [9, 11, 7, 6, 6, 4] }).answer).toBe(k.answer);
  });
});

describe("quality gate", () => {
  it("passes every level", () => {
    for (const l of levels.levels) expect(qualityProblems(parsePuzzle(l.puzzle)), l.id).toEqual([]);
  });
  it("rejects a puzzle the obvious first try solves", () => {
    const easy = { weights: [6, 6, 3, 3, 2, 2] };
    expect(tilt(easy, greedySeating(easy))).toBe(0);
    expect(qualityProblems(easy).join(" ")).toMatch(/obvious first try/);
  });
  it("rejects a puzzle with lots of ways to win", () => {
    expect(qualityProblems({ weights: [1, 1, 2, 2, 3, 3] }).join(" ")).toMatch(/too many ways|random seating/);
  });
});

describe("moves", () => {
  it("places a cat, swaps with an occupant and takes it back off", () => {
    let s = place(fresh(), P, MAX, 0, 2);
    expect(s.seats[2]).toBe(0);
    s = place(s, P, MAX, 1, 3);
    s = place(s, P, MAX, 1, 2); // cat 1 onto cat 0's seat: cat 0 goes to seat 3
    expect(s.seats[2]).toBe(1);
    expect(s.seats[3]).toBe(0);
    s = place(s, P, MAX, 4, 3); // from the tray onto cat 0: cat 0 back to the tray
    expect(s.seats).toEqual([null, null, 1, 4, null, null]);
    s = unseat(s, P, MAX, 4);
    expect(s.seats).toEqual([null, null, 1, null, null, null]);
  });
  it("never mutates", () => {
    const s = fresh();
    place(s, P, MAX, 0, 0);
    expect(s.seats).toEqual(emptySeating());
  });
  it("ignores nonsense", () => {
    const s = fresh();
    expect(place(s, P, MAX, 9, 0)).toBe(s);
    expect(place(s, P, MAX, 0, 6)).toBe(s);
    expect(unseat(s, P, MAX, 0)).toBe(s);
  });
});

describe("checks", () => {
  it("needs every cat seated", () => {
    expect(checkBlocker(place(fresh(), P, MAX, 0, 0), P, MAX)).toBe("incomplete");
    expect(check(fresh(), P, MAX).checks).toHaveLength(0);
  });
  it("refuses a seesaw that looks the same as one already checked", () => {
    const s = check(seated([0, 1, 2, 3, 4, 5]), P, MAX);
    expect(checkBlocker(s, P, MAX)).toBe("repeat");
    // Cats 1 and 2 both weigh 6: swapping them looks the same.
    expect(checkBlocker({ ...s, seats: toSeating([0, 2, 1, 3, 4, 5]) }, P, MAX)).toBe("repeat");
  });
  it("wins on a balanced check and stops there", () => {
    const s = check(seated(BALANCED), P, MAX);
    expect(statusOf(s, P, MAX)).toBe("won");
    expect(checkBlocker(s, P, MAX)).toBe("over");
    expect(place(s, P, MAX, 0, 0)).toBe(s);
  });
  it("loses after the last check", () => {
    let s = fresh();
    for (const x of [[0, 1, 2, 3, 4, 5], [5, 4, 3, 2, 1, 0], [0, 1, 3, 2, 4, 5]]) s = check({ ...s, seats: toSeating(x) }, P, MAX);
    expect(statusOf(s, P, MAX)).toBe("playing");
    s = check({ ...s, seats: toSeating([4, 0, 1, 2, 5, 3]) }, P, MAX);
    expect(statusOf(s, P, MAX)).toBe("lost");
  });
  it("shows a balanced seesaw close to the player's last one after a loss", () => {
    const last = toSeating([4, 0, 1, 2, 5, 3]);
    const answer = nearestSolution(P, last);
    expect(tilt(P, toSeating(answer))).toBe(0);
  });
});

describe("scoring", () => {
  const solvedOn = (n: number) => {
    let s = fresh();
    const tipped = [[0, 1, 2, 3, 4, 5], [5, 4, 3, 2, 1, 0], [0, 1, 3, 2, 4, 5]];
    for (const x of tipped.slice(0, n - 1)) s = check({ ...s, seats: toSeating(x) }, P, MAX);
    return resultOf(check({ ...s, seats: toSeating(BALANCED) }, P, MAX), P, MAX);
  };
  it("scores 100, 80, 60, 40 by the check that balanced it", () => {
    expect([1, 2, 3, 4].map((n) => solvedOn(n).score)).toEqual([100, 80, 60, 40]);
    expect(solvedOn(1).perfect).toBe(true);
    expect(solvedOn(2).perfect).toBe(false);
    expect(solvedOn(3).scoreLabel).toBe("Solved in 3/4");
    expect(solvedOn(3).outcome).toBe("won");
  });
  it("a loss scores 0 and says Out of tries", () => {
    let s = fresh();
    for (const x of [[0, 1, 2, 3, 4, 5], [5, 4, 3, 2, 1, 0], [0, 1, 3, 2, 4, 5], [4, 0, 1, 2, 5, 3]]) s = check({ ...s, seats: toSeating(x) }, P, MAX);
    const r = resultOf(s, P, MAX);
    expect(r).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "Out of tries", tries: 4 });
  });
  it("shares the tilts, never the weights or seats", () => {
    const r = solvedOn(3);
    expect(r.shareBody.length).toBeLessThanOrEqual(600);
    expect(r.shareBody).not.toMatch(/\d/);
    expect(r.shareBody.split("\n")[0]).toBe("➡️ ⬅️ ⚖️");
  });
});

describe("restore", () => {
  it.each([null, 7, "x", { checks: "no" }, { seats: [1, 1, null, null, null, null] }, { checks: [[0, 0, 0, 0, 0, 0]] }])("sanitizes %j", (raw) => {
    const s = restoreState(raw, P, MAX);
    expect(s.checks).toEqual([]);
    expect(s.seats).toEqual(emptySeating());
  });
  it("keeps valid checks and the current seating", () => {
    const saved = { seats: [0, 1, 2, null, null, null], checks: [[0, 1, 2, 3, 4, 5]] };
    const s = restoreState(JSON.parse(JSON.stringify(saved)), P, MAX);
    expect(s.checks).toEqual([[0, 1, 2, 3, 4, 5]]);
    expect(s.seats).toEqual([0, 1, 2, null, null, null]);
  });
  it("caps checks at the end of the game and shows the last seating once over", () => {
    const saved = { seats: [null, null, null, null, null, null], checks: [BALANCED, [0, 1, 2, 3, 4, 5]] };
    const s = restoreState(saved, P, MAX);
    expect(s.checks).toEqual([BALANCED]);
    expect(s.seats).toEqual(toSeating(BALANCED));
  });
  it("keeps an empty seat as -1 in a 5-cat check", () => {
    const p = { weights: [5, 4, 5, 6, 9] };
    const s = check(seated([0, 1, -1, 2, 3, 4]), p, MAX);
    expect(restoreState(JSON.parse(JSON.stringify(s)), p, MAX).checks).toEqual([[0, 1, -1, 2, 3, 4]]);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "seesaw").map((p) => [file, p.puzzle] as const));
  it.runIf(mine.length > 0).each(mine)("%s is a valid, good puzzle", (_, puzzle) => {
    expect(qualityProblems(parsePuzzle(puzzle))).toEqual([]);
  });
  it("levels never repeat a daily puzzle or each other", () => {
    const keys = [...mine.map(([, p]) => contentKeys(parsePuzzle(p))), ...levels.levels.map((l) => contentKeys(parsePuzzle(l.puzzle)))];
    expect(new Set(keys.map((k) => k.answer)).size).toBe(keys.length);
    expect(new Set(keys.map((k) => k.options.join(","))).size).toBe(keys.length);
  });
});
