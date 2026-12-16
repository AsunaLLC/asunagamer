import { describe, expect, it } from "vitest";
import content from "../../../content/daily/purrtent-pending.json";
import pkg from "../package.json";
import { fileClaim, isRevealing, isValidPuzzle, progressOf, type Puzzle, restoreState, resultOf, type State } from "./logic";

const puzzle = content.puzzle as Puzzle;
const MAX = pkg.purrhaps.maxTries;
const empty = (): State => ({ version: 2, picks: [], advanced: 0, selected: null });
const advance = (s: State): State => ({ ...s, advanced: progressOf(s, puzzle, MAX).found });
function solve(misses = 0): State {
  let state = empty();
  for (const d of puzzle.drawings) {
    for (const wrong of d.claims.map((_, i) => i).filter((i) => i !== d.correct).slice(0, misses)) {
      state = fileClaim(state, puzzle, MAX, wrong);
    }
    misses = 0;
    state = advance(fileClaim(state, puzzle, MAX, d.correct));
  }
  return state;
}

describe("scheduled evidence cases", () => {
  it("validates the scheduled file and uses five different correct positions", () => {
    expect(content.game).toBe(pkg.purrhaps.id);
    expect(isValidPuzzle(content.puzzle)).toBe(true);
    expect(new Set(puzzle.drawings.map((d) => d.correct)).size).toBe(5);
    expect(pkg.purrhaps.rules).not.toMatch(/drag|decoys|how many/i);
    expect(pkg.version).not.toBe("0.1.0");
  });

  it.each([
    null,
    { ...puzzle, drawings: puzzle.drawings.slice(1) },
    { ...puzzle, source: "" },
    ...[
      { image: "constructor" }, { patent: "528671" }, { year: 1894.5 }, { note: "a\nb" },
      { question: "" }, { evidence: ["Only one"] }, { evidence: ["a", 7] },
      { claims: ["a", "b"] }, { claims: ["a", "b", "c", "d", "A"] },
      { correct: 5 }, { correct: -1 }, { correct: 0.5 }, { correct: "2" },
    ].map((bad) => ({ ...puzzle, drawings: [{ ...puzzle.drawings[0], ...bad }, ...puzzle.drawings.slice(1)] })),
    { ...puzzle, drawings: [puzzle.drawings[0], puzzle.drawings[0], ...puzzle.drawings.slice(2)] },
  ])("rejects malformed or ambiguous content %#", (value) => {
    expect(isValidPuzzle(value)).toBe(false);
  });
});

describe("case progression", () => {
  it("files only the current case, preserving mistakes without rematching anything", () => {
    const first = fileClaim(empty(), puzzle, MAX, 0);
    expect(progressOf(first, puzzle, MAX)).toMatchObject({ found: 0, used: 1, left: 7 });
    const correct = fileClaim(first, puzzle, MAX, puzzle.drawings[0]!.correct);
    expect(progressOf(correct, puzzle, MAX)).toMatchObject({ found: 1, used: 2, current: 1 });
    expect(isRevealing(correct, puzzle, MAX)).toBe(true);
    expect(fileClaim(correct, puzzle, MAX, 1)).toBe(correct);
    expect(isRevealing(advance(correct), puzzle, MAX)).toBe(false);
    expect(first.picks).toEqual([0]);
  });

  it("refuses duplicate and invalid claims without charging a paw", () => {
    const state = fileClaim(empty(), puzzle, MAX, 0);
    for (const n of [0, -1, 5, NaN, 1.5]) expect(fileClaim(state, puzzle, MAX, n)).toBe(state);
  });

  it("wins on the final available filing and stops all later moves", () => {
    const state = solve(3);
    expect(progressOf(state, puzzle, MAX)).toMatchObject({ found: 5, used: MAX, left: 0, status: "won" });
    expect(fileClaim(state, puzzle, MAX, 0)).toBe(state);
  });
});

describe("scoring and loss", () => {
  it.each([[0, 100], [1, 80], [2, 60], [3, 40]])("scores %i extra filings as %i", (misses, score) => {
    expect(resultOf(solve(misses), puzzle, MAX)).toMatchObject({
      outcome: "won", tries: 5 + misses, score, perfect: misses === 0,
    });
  });

  it("loses exactly at the limit and retains credit for cases approved", () => {
    let state = empty();
    for (let r = 0; r < 2; r++) {
      const d = puzzle.drawings[r]!;
      for (const pick of d.claims.map((_, i) => i).filter((i) => i !== d.correct)) {
        state = fileClaim(state, puzzle, MAX, pick);
      }
      if (r === 0) state = advance(fileClaim(state, puzzle, MAX, d.correct));
    }
    expect(resultOf(state, puzzle, MAX)).toMatchObject({ outcome: "lost", tries: MAX, score: 6, perfect: false });
    expect(fileClaim(state, puzzle, MAX, puzzle.drawings[1]!.correct)).toBe(state);
  });

  it("reports spoiler-free share cards and SDK-safe metadata", () => {
    expect(resultOf(empty(), puzzle, MAX)).toBeNull();
    for (const s of [solve(), solve(3)]) {
      const result = resultOf(s, puzzle, MAX)!;
      expect(result.scoreLabel.length).toBeLessThanOrEqual(80);
      expect(result.scoreLabel).not.toMatch(/[\r\n]|\p{Extended_Pictographic}/u);
      expect(result.shareBody.length).toBeLessThanOrEqual(600);
      expect(result.shareBody).toMatch(/^[\p{Extended_Pictographic}\uFE0F \n]+$/u);
      for (const d of puzzle.drawings) expect(result.shareBody).not.toContain(d.answer);
    }
    expect(resultOf(solve(), puzzle, MAX)!.shareBody).toBe("🟪\n🟪\n🟪\n🟪\n🟪\n😾");
  });
});

describe("saved-state boundary", () => {
  it("rejects junk and deliberately resets legacy matching saves", () => {
    for (const saved of [null, 7, "x", { filings: [["Mousetrap"]] }, { version: 2, picks: "x" }]) {
      expect(restoreState(saved, puzzle, MAX)).toEqual(empty());
    }
  });

  it("restores selection, rejected claims and pending explanations", () => {
    const state = { ...fileClaim(empty(), puzzle, MAX, 0), selected: 3 };
    expect(restoreState(state, puzzle, MAX)).toEqual(state);
    const revealing = fileClaim(state, puzzle, MAX, 2);
    expect(restoreState(revealing, puzzle, MAX)).toEqual(revealing);
    expect(restoreState({ ...state, selected: 0 }, puzzle, MAX).selected).toBeNull();
    expect(restoreState({ ...state, selected: 9 }, puzzle, MAX).selected).toBeNull();
  });

  it("stops replay at duplicates, bad indexes and completion, and clamps advancement", () => {
    expect(restoreState({ version: 2, picks: [0, 0, 2] }, puzzle, MAX).picks).toEqual([0]);
    expect(restoreState({ version: 2, picks: [0, null, 2] }, puzzle, MAX).picks).toEqual([0]);
    const won = solve();
    expect(restoreState({ ...won, picks: [...won.picks, 0] }, puzzle, MAX).picks).toEqual(won.picks);
    expect(restoreState({ ...won, advanced: -100 }, puzzle, MAX).advanced).toBe(4);
    expect(restoreState({ ...won, advanced: 100 }, puzzle, MAX).advanced).toBe(5);
    const saved = { version: 2, picks: [0], advanced: 0 };
    const restored = restoreState(saved, puzzle, MAX);
    saved.picks.push(1);
    expect(restored.picks).toEqual([0]);
  });
});
