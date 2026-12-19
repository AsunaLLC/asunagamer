import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import levelFile from "../../../content/levels/wiki-pulse.json";
import { contentKeys, parsePuzzle } from "./content";
import demo from "./demo-data.json";
import {
  applyAnswer,
  currentGraph,
  decoyOf,
  fitsFor,
  graphPoints,
  isValidPuzzle,
  MAX_POINTS,
  PASS_POINTS,
  POINTS_PER_GRAPH,
  pointsOf,
  triesLeft,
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
/** A third wrong answer: the answer of the graph two along. */
const wrongThird = (graph: number): Answer => ({ graph, subject: ANSWER[graph + 2]! });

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

  it("settles right answers and rules out wrong ones on that graph only", () => {
    const p = progressOf(play([hit(0), miss(1)]), puzzle);
    expect(p.matched).toEqual([2, null, null, null, null]);
    expect(p.ruledOut[1]).toEqual([DECOY]);
    expect(triesLeft(p, 1)).toBe(2);
    expect(p.verdicts).toEqual(["first", null, null, null, null]);
    expect(p.status).toBe("playing");
  });

  it("refuses later graphs, settled graphs, repeat pairs and taken subjects", () => {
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

  it("gives each graph its own three tries: a third wrong answer shows the answer and moves on", () => {
    const s = play([miss(0), wrongLater(0), wrongThird(0)]);
    const p = progressOf(s, puzzle);
    expect(p.matched[0]).toBe(ANSWER[0]);
    expect(p.verdicts[0]).toBe("revealed");
    expect(currentGraph(p)).toBe(1);
    expect(triesLeft(p, 1)).toBe(3);
    expect(p.status).toBe("playing");
    expect(applyAnswer(s, puzzle, hit(0))).toBeNull();
    expect(applyAnswer(s, puzzle, hit(1))).not.toBeNull();
  });

  it("always reaches the last graph, however many answers were wrong", () => {
    const p = progressOf(play([0, 1, 2].flatMap((g) => [miss(g), wrongLater(g), wrongThird(g)]).concat([miss(3), wrongLater(3)])), puzzle);
    expect(p.misses).toBe(11);
    expect(currentGraph(p)).toBe(4);
    expect(p.status).toBe("playing");
  });

  it("shows the answer for no points when a wrong answer leaves only one name", () => {
    // Graph E is always its answer against the decoy: the other four names are taken.
    const p = progressOf(play([hit(0), hit(1), hit(2), hit(3), miss(4)]), puzzle);
    expect(p.verdicts[4]).toBe("revealed");
    expect(p.matched).toEqual(ANSWER);
    expect(pointsOf(p)).toBe(12);
    expect(p.status).toBe("won");
  });
});

describe("results", () => {
  const allFirst = [hit(0), hit(1), hit(2), hit(3), hit(4)];

  it.each([
    ["every graph right first try", allFirst, "won", 15, 5, true],
    ["one graph right on the second try", [miss(0), ...allFirst], "won", 14, 6, false],
    ["four right first try and the last one missed: 12 points, the pass bar", [hit(0), hit(1), hit(2), hit(3), miss(4)], "won", 12, 5, false],
    ["11 points, the chance line", [miss(0), hit(0), hit(1), hit(2), hit(3), miss(4)], "lost", 11, 6, false],
    ["every answer shown", [0, 1, 2].flatMap((g) => [miss(g), wrongLater(g), wrongThird(g)]).concat([miss(3), wrongLater(3), miss(4)]), "lost", 0, 12, false],
  ] as const)("%s", (_, answers, outcome, points, tries, perfect) => {
    const r = resultOf(progressOf(play([...answers]), puzzle))!;
    expect(PASS_POINTS).toBe(12);
    expect(r).toMatchObject({ outcome, score: Math.max(0, points - 11) * 25, tries, perfect, scoreLabel: `${points}/${MAX_POINTS} points` });
  });

  it("scores each graph 3, 2, 1 or 0 points and rescales the points above the chance line", () => {
    const p = progressOf(play([miss(0), hit(0), miss(1), wrongLater(1), hit(1), hit(2), hit(3), hit(4)]), puzzle);
    expect(p.verdicts.map(graphPoints)).toEqual([2, 1, 3, 3, 3]);
    expect(resultOf(p)!.score).toBe(25);
  });

  it("is null while playing", () => {
    expect(resultOf(progressOf(play([hit(0)]), puzzle))).toBeNull();
  });

  it("shares answers per graph without naming any subject", () => {
    const r = resultOf(progressOf(play([hit(0), miss(1), hit(1), hit(2), hit(3), hit(4)]), puzzle))!;
    expect(r.shareBody).toBe("📈 A🟪 B⬛🟪 C🟪 D🟪 E🟪\n🐾 Curiosity didn't kill this cat.");
    const lost = resultOf(progressOf(play([miss(0), wrongLater(0), wrongThird(0), miss(1), wrongLater(1), hit(1), hit(2), hit(3), hit(4)]), puzzle))!;
    expect(lost.shareBody).toBe("📈 A⬛⬛⬛ B⬛⬛🟪 C🟪 D🟪 E🟪\n😿 Curiosity killed the cat.");
    for (const s of puzzle.subjects) expect(r.shareBody).not.toContain(s.name);
    expect(r.shareBody.length).toBeLessThanOrEqual(600);
  });

  it("lets random answers reach the pass bar 1 time in 20, on any puzzle", () => {
    // Exact and fast. A settled graph always takes its true subject, so the names left for
    // graph g don't depend on how earlier graphs went: walk each graph's random answers with
    // the real rules on its own, then combine the five points distributions.
    let total = [1];
    for (let g = 0; g < 5; g++) {
      const before = Array.from({ length: g }, (_, k) => hit(k));
      const dist = [0, 0, 0, 0];
      const walk = (answers: Answer[], weight: number) => {
        const p = progressOf(play([...before, ...answers]), puzzle);
        const v = p.verdicts[g] ?? null;
        if (v !== null) {
          expect(p.matched[g]).toBe(ANSWER[g]);
          dist[graphPoints(v)]! += weight;
          return;
        }
        const fits = fitsFor(p, g);
        for (const subject of fits) walk([...answers, { graph: g, subject }], weight / fits.length);
      };
      walk([], 1);
      const next = Array(total.length + 3).fill(0);
      total.forEach((a, x) => dist.forEach((b, y) => (next[x + y] += a * b)));
      total = next;
    }
    const chance = total.slice(PASS_POINTS).reduce((sum, x) => sum + x, 0);
    expect(chance).toBeCloseTo(0.0486, 3);
    // One point lower would let random answers pass more than 1 time in 10.
    expect(total.slice(PASS_POINTS - 1).reduce((sum, x) => sum + x, 0)).toBeGreaterThan(0.1);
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
    const saved = { pounces: [hit(0), hit(1), hit(2), hit(3), hit(4), miss(4)] };
    expect(restoreState(saved, puzzle).pounces).toHaveLength(5);
  });
});

describe("topWeeks", () => {
  it("picks distinct spikes, tallest first", () => {
    const views = [1, 50, 60, 2, 1, 1, 1, 1, 1, 40, 1, null];
    expect(topWeeks(views, 3, 3)).toEqual([2, 9]);
  });
});

// ------------------------------------------------------- content checks

/** Checks every Wiki Pulse payload must pass, daily or level. */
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

// ------------------------------------------------------------------ levels

const levels = levelFile.levels;

describe("levels", () => {
  it("are three levels for this game with stable ids, easiest first", () => {
    expect(levelFile.game).toBe("wiki-pulse");
    expect(levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    expect(levels.map((l) => l.name.split(":")[0])).toEqual(["Approachable", "Typical", "Hard"]);
  });

  describe.each(levels.map((l) => [l.name, l.puzzle] as const))("%s", (_, raw) => checkContent(raw));

  it("never reuse an answer, line-up or subject from the daily queue or each other", () => {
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
