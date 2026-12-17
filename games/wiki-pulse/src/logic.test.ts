import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import playtest from "../../../content/playtest/wiki-pulse.json";
import { contentKeys, parsePuzzle } from "./content";
import demo from "./demo-data.json";
import {
  applyAnswer,
  currentGraph,
  decoyOf,
  isValidPuzzle,
  LIVES,
  type Answer,
  progressOf,
  type Puzzle,
  restoreState,
  resultOf,
  type State,
  topWeeks,
} from "./logic";

const weeks = 30;
const flat = (spikeAt: number): number[] => Array.from({ length: weeks }, (_, i) => (i === spikeAt ? 900 : 100));

/** Graph g's answer is subject ANSWER[g]; subject 5 is the decoy. */
const ANSWER = [2, 4, 1, 0, 3];
const DECOY = 5;

function makePuzzle(): Puzzle {
  return {
    source: { project: "en.wikipedia", agent: "user", start: "2020-01-06", weeks, fetched: "2026-12-16" },
    subjects: ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"].map((name) => ({ name, kind: "Test subject", article: name })),
    graphs: ANSWER.map((subject, g) => ({
      subject,
      views: flat(g * 5),
      peak: { date: "2020-02-03", views: 1000 },
      story: "A test story.",
      notes: [{ date: "2020-02-03", text: "Something happened" }],
    })),
    decoy: "Foxtrot had no graph.",
  };
}

const puzzle = makePuzzle();
const play = (pounces: Answer[]): State => pounces.reduce<State>((s, p) => applyAnswer(s, puzzle, p) ?? s, { pounces: [] });
const hit = (graph: number): Answer => ({ graph, subject: ANSWER[graph]! });
const miss = (graph: number): Answer => ({ graph, subject: DECOY });
/** A wrong answer for `graph` that isn't the decoy: the answer of a later graph. */
const wrongLater = (graph: number): Answer => ({ graph, subject: ANSWER[graph + 1]! });

describe("puzzle validation", () => {
  it("accepts a well-formed puzzle and the demo data", () => {
    expect(isValidPuzzle(puzzle)).toBe(true);
    expect(isValidPuzzle(demo)).toBe(true);
  });

  it.each([
    ["a repeated answer", (p: Puzzle) => (p.graphs[1]!.subject = p.graphs[0]!.subject)],
    ["a short series", (p: Puzzle) => p.graphs[0]!.views.pop()],
    ["a negative count", (p: Puzzle) => (p.graphs[0]!.views[3] = -1)],
    ["an all-empty series", (p: Puzzle) => (p.graphs[0]!.views = p.graphs[0]!.views.map(() => null))],
    ["a peak below the weekly max", (p: Puzzle) => (p.graphs[0]!.peak.views = 10)],
    ["a note outside the window", (p: Puzzle) => (p.graphs[0]!.notes[0]!.date = "2019-01-01")],
    ["an impossible date", (p: Puzzle) => (p.graphs[0]!.peak.date = "2020-02-30")],
    ["a duplicate subject name", (p: Puzzle) => (p.subjects[1]!.name = "Alpha")],
    ["no decoy", (p: Puzzle) => p.subjects.pop()],
    ["a missing decoy story", (p: Puzzle) => ((p as { decoy?: string }).decoy = "")],
    ["a decoy that has a graph", (p: Puzzle) => (p.graphs[0]!.subject = DECOY) && (p.graphs[1]!.subject = DECOY)],
    ["markup-length text", (p: Puzzle) => (p.graphs[0]!.story = "x".repeat(241))],
  ])("rejects %s", (_, mutate) => {
    const p = makePuzzle();
    mutate(p);
    expect(isValidPuzzle(p)).toBe(false);
  });
});

describe("answering in order", () => {
  it("asks about one graph at a time, starting with A", () => {
    expect(currentGraph(progressOf(play([]), puzzle))).toBe(0);
    expect(currentGraph(progressOf(play([hit(0)]), puzzle))).toBe(1);
    expect(currentGraph(progressOf(play([hit(0), miss(1)]), puzzle))).toBe(1);
  });

  it("locks right answers, rules out wrong ones and costs a try only for wrong ones", () => {
    const p = progressOf(play([hit(0), miss(1)]), puzzle);
    expect(p.matched).toEqual([2, null, null, null, null]);
    expect(p.ruledOut[1]).toEqual([DECOY]);
    expect(p.misses).toBe(1);
    expect(p.status).toBe("playing");
  });

  it("refuses later graphs, solved graphs, repeat pairs and taken subjects", () => {
    const s = play([hit(0), miss(1)]);
    expect(applyAnswer(s, puzzle, hit(2))).toBeNull();
    expect(applyAnswer(s, puzzle, { graph: 0, subject: 0 })).toBeNull();
    expect(applyAnswer(s, puzzle, miss(1))).toBeNull();
    expect(applyAnswer(s, puzzle, { graph: 1, subject: ANSWER[0]! })).toBeNull();
    expect(applyAnswer(s, puzzle, { graph: 5, subject: 0 })).toBeNull();
    expect(applyAnswer(s, puzzle, hit(1))).not.toBeNull();
  });

  it("knows which subject is the decoy", () => {
    expect(decoyOf(puzzle)).toBe(DECOY);
  });

  it("leaves the last graph open while the decoy could still fit it", () => {
    const p = progressOf(play([hit(0), hit(1), hit(2), hit(3)]), puzzle);
    expect(currentGraph(p)).toBe(4);
    expect(p.autoMatched).toBeNull();
    expect(p.status).toBe("playing");
  });

  it("drops a graph into place once only one name could fit it", () => {
    const p = progressOf(play([hit(0), hit(1), hit(2), hit(3), miss(4)]), puzzle);
    expect(p.autoMatched).toBe(4);
    expect(p.matched).toEqual(ANSWER);
    expect(p.status).toBe("won");
    const early = progressOf(play([hit(0), hit(1), hit(2), miss(3), wrongLater(3)]), puzzle);
    expect(early.autoMatched).toBe(3);
    expect(currentGraph(early)).toBe(4);
    expect(early.status).toBe("playing");
  });

  it("is lost on the third wrong answer", () => {
    const s = play([miss(0), wrongLater(0), hit(0), miss(1)]);
    const p = progressOf(s, puzzle);
    expect(p.status).toBe("lost");
    expect(applyAnswer(s, puzzle, hit(1))).toBeNull();
  });
});

describe("results", () => {
  it.each([
    [0, 100, "Purrfect"],
    [1, 85, "Great"],
    [2, 70, "Good"],
  ])("a win with %i wrong answers scores %i (%s)", (misses, score) => {
    const misplays = [miss(0), miss(1)].slice(0, misses);
    const order = [misplays[0], hit(0), misplays[1], hit(1), hit(2), hit(3), hit(4)].filter((x): x is Answer => !!x);
    const r = resultOf(progressOf(play(order), puzzle))!;
    expect(r).toMatchObject({ outcome: "won", score, tries: misses + 1, perfect: misses === 0 });
    expect(r.scoreLabel).toBe(`Solved in ${misses + 1}/${LIVES}`);
  });

  it("scores a loss by graphs matched and spends every try", () => {
    const r = resultOf(progressOf(play([hit(0), hit(1), miss(2), wrongLater(2), { graph: 2, subject: ANSWER[4]! }]), puzzle))!;
    expect(r).toMatchObject({ outcome: "lost", score: 20, tries: LIVES, perfect: false, scoreLabel: "Out of tries" });
  });

  it("is null while playing", () => {
    expect(resultOf(progressOf(play([hit(0)]), puzzle))).toBeNull();
  });

  it("shares answers per graph without naming any subject", () => {
    const r = resultOf(progressOf(play([hit(0), miss(1), hit(1), miss(2), hit(2), hit(3), hit(4)]), puzzle))!;
    expect(r.shareBody).toBe("📈 A🟪 B⬛🟪 C⬛🟪 D🟪 E🟪\n🐾 Curiosity didn't kill this cat.");
    const lost = resultOf(progressOf(play([miss(0), wrongLater(0), hit(0), miss(1)]), puzzle))!;
    expect(lost.shareBody).toBe("📈 A⬛⬛🟪 B⬛ C⬜ D⬜ E⬜\n😿 Curiosity killed the cat.");
    for (const s of puzzle.subjects) expect(r.shareBody).not.toContain(s.name);
    expect(r.shareBody.length).toBeLessThanOrEqual(600);
  });
});

describe("restoring state", () => {
  it("keeps legal answers and drops junk, including answers out of order", () => {
    const saved = { pounces: [hit(0), { graph: 0, subject: 1 }, "x", hit(3), { graph: 9, subject: 0 }, { graph: 1, subject: 6 }, miss(1)] };
    expect(restoreState(saved, puzzle).pounces).toEqual([hit(0), miss(1)]);
    expect(restoreState(null, puzzle).pounces).toEqual([]);
    expect(restoreState({ pounces: "nope" }, puzzle).pounces).toEqual([]);
  });

  it("stops at the end of the game", () => {
    const saved = { pounces: [miss(0), wrongLater(0), hit(0), miss(1), hit(1)] };
    expect(restoreState(saved, puzzle).pounces).toHaveLength(4);
  });
});

describe("topWeeks", () => {
  it("picks distinct spikes, tallest first", () => {
    const views = [1, 50, 60, 2, 1, 1, 1, 1, 1, 40, 1, null];
    expect(topWeeks(views, 3, 3)).toEqual([2, 9]);
  });
});

// ------------------------------------------------------- content checks

/** Checks every Wiki Pulse payload must pass, daily or playtest. */
function checkContent(raw: unknown) {
  const real = raw as Puzzle;
  const weekOf = (iso: string) => Math.floor((Date.parse(iso) - Date.parse(real.source.start)) / (7 * 86_400_000));

  it("is a valid puzzle", () => {
    expect(isValidPuzzle(raw)).toBe(true);
    expect(() => parsePuzzle(raw)).not.toThrow();
  });

  it("agrees between each busiest day and its week", () => {
    for (const g of real.graphs) expect(g.views[weekOf(g.peak.date)]!).toBeGreaterThanOrEqual(Math.floor(g.peak.views / 7));
  });

  it("pins every note on a visible bump or on the first logged week", () => {
    for (const g of real.graphs) {
      const known = g.views.filter((v): v is number => v !== null).sort((a, b) => a - b);
      const median = known[Math.floor(known.length / 2)]!;
      const firstLogged = g.views.findIndex((v) => v !== null);
      for (const n of g.notes) {
        const week = weekOf(n.date);
        const near = g.views.slice(Math.max(0, week - 1), week + 2).map((v) => v ?? 0);
        const bump = Math.max(...near) >= 2 * median;
        expect(bump || Math.abs(week - firstLogged) <= 1, `${real.subjects[g.subject]!.name}: ${n.date}`).toBe(true);
      }
    }
  });

  it("never shows two curves that look alike", () => {
    const norm = real.graphs.map((g) => {
      const max = Math.max(...g.views.map((v) => v ?? 0));
      return g.views.map((v) => (v ?? 0) / max);
    });
    const correlation = (a: number[], b: number[]) => {
      const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
      const [ma, mb] = [mean(a), mean(b)];
      let [num, da, db] = [0, 0, 0];
      a.forEach((v, i) => {
        num += (v - ma) * (b[i]! - mb);
        da += (v - ma) ** 2;
        db += (b[i]! - mb) ** 2;
      });
      return num / Math.sqrt(da * db);
    };
    for (let a = 0; a < norm.length; a++) {
      for (let b = a + 1; b < norm.length; b++) expect(Math.abs(correlation(norm[a]!, norm[b]!))).toBeLessThan(0.8);
    }
  });

  it("keeps answers out of the stories and notes of other graphs", () => {
    real.graphs.forEach((g, i) => {
      const others = real.subjects.filter((_, s) => s !== g.subject && s !== decoyOf(real)).map((s) => s.name);
      const text = [g.story, ...g.notes.map((n) => n.text)].join(" ");
      for (const name of others) expect(text, `graph ${i} mentions ${name}`).not.toContain(name);
    });
  });
}

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "wiki-pulse").map((p) => [file, p.puzzle] as const));

describe("scheduled content", () => {
  it("is queued", () => {
    expect(mine.length).toBeGreaterThan(0);
  });

  describe.each(mine)("%s", (_, raw) => checkContent(raw));
});

// ------------------------------------------------------- playtest levels

const levels = playtest.levels;

describe("playtest levels", () => {
  it("are three fresh levels for this game", () => {
    expect(playtest.game).toBe("wiki-pulse");
    expect(levels).toHaveLength(3);
    for (const l of levels) expect(l.name.length).toBeGreaterThan(0);
  });

  describe.each(levels.map((l) => [l.name, l.puzzle] as const))("%s", (_, raw) => checkContent(raw));

  it("never reuse an answer or line-up from the queue or each other, so any could become a real day", () => {
    const keyed = [...mine.map(([, raw]) => raw), ...levels.map((l) => l.puzzle)].map((raw, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: "wiki-pulse",
      keys: contentKeys(parsePuzzle(raw)),
    }));
    expect(findRepeats(keyed)).toEqual([]);
    const queued = new Set(mine.flatMap(([, raw]) => (raw as Puzzle).subjects.map((s) => s.name)));
    for (const l of levels) for (const s of (l.puzzle as Puzzle).subjects) expect(queued.has(s.name), s.name).toBe(false);
  });
});
