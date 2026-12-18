import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import pkg from "../package.json";
import { contentKeys, parsePuzzle } from "./content";
import {
  choicesOf,
  clearLine,
  decoysOf,
  isValidRun,
  isWasted,
  knowledgeOf,
  type Machine,
  pawsOf,
  puzzleProblem,
  type Puzzle,
  reach,
  restoreState,
  scoreOf,
  resultOf,
  type Run,
  startingDraft,
  type State,
  statusOf,
  togglePart,
  works,
} from "./logic";

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const scheduled = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === pkg.purrhaps.id)
  .map((p) => p.puzzle);

const MAX = pkg.purrhaps.maxTries;
/** The test puzzle has two machines, so six paws. */
const PAWS = 6;
const IMG = (n: number) => `data:image/webp;base64,${"A".repeat(n)}`;

function machine(over: Partial<Machine> = {}, n = 1): Machine {
  return {
    image: IMG(n),
    title: "Coffee-mill",
    patent: `35${n},290`,
    year: 1886,
    inventors: "Ferdinand Stamm",
    figure: "Fig. 1",
    action: "Turn the crank",
    job: "grind the beans",
    parts: [
      { id: "A", name: "Crank", x: 90, y: 5 },
      { id: "B", name: "Shank", x: 50, y: 40 },
      { id: "C", name: "Nut", x: 50, y: 70 },
      { id: "D", name: "Hopper", x: 30, y: 30 },
      { id: "E", name: "Box", x: 10, y: 80 },
    ],
    start: "A",
    chain: ["B", "C"],
    note: "The crank turns the nut.",
    ...over,
  };
}

// Machine 0: A > B > C (decoys D, E). Machine 1: A > D > B > E (decoys C, F, G).
const puzzle: Puzzle = {
  machines: [
    machine({}, 1),
    machine(
      {
        parts: [
          { id: "A", name: "Crank", x: 1, y: 1 },
          { id: "B", name: "Pinion", x: 2, y: 2 },
          { id: "C", name: "Frame", x: 3, y: 3 },
          { id: "D", name: "Gear", x: 4, y: 4 },
          { id: "E", name: "Blades", x: 5, y: 5 },
          { id: "F", name: "Handle", x: 6, y: 6 },
          { id: "G", name: "Bearing", x: 7, y: 7 },
        ],
        chain: ["D", "B", "E"],
      },
      2,
    ),
  ],
  source: "Expired US patents.",
};
const run = (machine: number, ...links: string[]): Run => ({ machine, links });
const RIGHT0 = run(0, "B", "C");
const RIGHT1 = run(1, "D", "B", "E");
const play = (...runs: Run[]): State => ({ runs });
/** Eight different wrong layouts for machine 1. */
const MISSES = [["C", "B", "E"], ["E", "B", "D"], ["F", "B", "E"], ["G", "B", "E"], ["B", "D", "E"], ["D", "E", "B"], ["D", "G", "E"], ["D", "C", "E"]].map((l) => run(1, ...l));

describe("scheduled content", () => {
  it("is scheduled at least once, and every puzzle passes validation", () => {
    expect(scheduled.length).toBeGreaterThan(0);
    for (const p of scheduled) {
      expect(puzzleProblem(p)).toBeNull();
      expect(() => parsePuzzle(p)).not.toThrow();
    }
  });

  it("never repeats an answer or a set of machines", () => {
    const keyed = scheduled.map((p, i) => ({ puzzleNumber: i + 1, slot: 1, game: "purrtent-pending", keys: contentKeys(p as Puzzle) }));
    expect(findRepeats(keyed)).toEqual([]);
  });
});

describe("puzzle validation", () => {
  const m = puzzle.machines[0]!;
  const other = puzzle.machines[1]!;
  it.each([
    ["not an object", null],
    ["one machine", { ...puzzle, machines: [m] }],
    ["four machines", { ...puzzle, machines: [m, other, machine({}, 3), machine({}, 4)] }],
    ["a remote image", { ...puzzle, machines: [{ ...m, image: "https://example.com/a.webp" }, other] }],
    ["a PNG image", { ...puzzle, machines: [{ ...m, image: "data:image/png;base64,AAAA" }, other] }],
    ["a huge image", { ...puzzle, machines: [{ ...m, image: IMG(70_000) }, other] }],
    ["a start that isn't a part", { ...puzzle, machines: [{ ...m, start: "Z" }, other] }],
    ["the start in its own chain", { ...puzzle, machines: [{ ...m, chain: ["A", "B"] }, other] }],
    ["a one-part chain", { ...puzzle, machines: [{ ...m, chain: ["B"] }, other] }],
    ["a repeated link", { ...puzzle, machines: [{ ...m, chain: ["B", "B"] }, other] }],
    ["too few decoys", { ...puzzle, machines: [{ ...m, chain: ["B", "C", "D"] }, other] }],
    ["repeated part ids", { ...puzzle, machines: [{ ...m, parts: [...m.parts.slice(0, 4), { ...m.parts[4]!, id: "A" }] }, other] }],
    ["a part off the drawing", { ...puzzle, machines: [{ ...m, parts: [...m.parts.slice(0, 4), { ...m.parts[4]!, x: 101 }] }, other] }],
    ["a bad patent number", { ...puzzle, machines: [{ ...m, patent: "351290" }, other] }],
    ["a multi-line note", { ...puzzle, machines: [{ ...m, note: "a\nb" }, other] }],
    ["the same patent twice", { ...puzzle, machines: [m, { ...other, patent: m.patent }] }],
    ["no source", { ...puzzle, source: "" }],
  ])("rejects %s", (_, p) => {
    expect(puzzleProblem(p)).not.toBeNull();
    expect(() => parsePuzzle(p)).toThrow();
  });

  it("lists choices and decoys", () => {
    expect(choicesOf(m)).toEqual(["B", "C", "D", "E"]);
    expect(decoysOf(other)).toEqual(["C", "F", "G"]);
  });

  it("keys the answer by chain and the content by patents", () => {
    const keys = contentKeys(puzzle);
    expect(keys.answer).toBe("US 351,290: Crank > Shank > Nut / US 352,290: Crank > Gear > Pinion > Blades");
    expect(keys.options).toEqual(["US 351,290", "US 352,290"]);
  });
});

describe("runs", () => {
  const m = puzzle.machines[1]!;

  it("goes as far as the first wrong link", () => {
    expect(reach(m, ["D", "B", "E"])).toBe(3);
    expect(reach(m, ["D", "E", "B"])).toBe(1);
    expect(reach(m, ["C", "B", "E"])).toBe(0);
    expect(works(m, ["D", "B", "E"])).toBe(true);
    expect(works(m, ["D", "B"])).toBe(false);
  });

  it("learns the working prefix and what jammed where", () => {
    const k = knowledgeOf(play(run(1, "D", "E", "B"), run(1, "C", "B", "E"), run(1, "D", "G", "B")), puzzle, 1);
    expect(k).toEqual({ solved: false, known: 1, jammed: [["C"], ["E", "G"], []], runs: 3 });
    expect(knowledgeOf(play(RIGHT1), puzzle, 1).solved).toBe(true);
    expect(knowledgeOf(play(RIGHT1), puzzle, 0).runs).toBe(0);
  });

  it("only accepts full layouts of real, distinct parts", () => {
    expect(isValidRun(RIGHT0, puzzle)).toBe(true);
    expect(isValidRun(run(0, "B"), puzzle)).toBe(false);
    expect(isValidRun(run(0, "B", "B"), puzzle)).toBe(false);
    expect(isValidRun(run(0, "A", "B"), puzzle)).toBe(false);
    expect(isValidRun(run(0, "B", "Z"), puzzle)).toBe(false);
    expect(isValidRun(run(2, "B", "C"), puzzle)).toBe(false);
    expect(isValidRun({ machine: 0.5, links: ["B", "C"] }, puzzle)).toBe(false);
  });

  it("calls a repeat or a solved machine a wasted run", () => {
    const state = play(run(0, "C", "B"), RIGHT1);
    expect(isWasted(run(0, "C", "B"), state, puzzle)).toBe(true);
    expect(isWasted(run(0, "B", "C"), state, puzzle)).toBe(false);
    expect(isWasted(run(1, "D", "E", "B"), state, puzzle)).toBe(true);
  });

  it("starts a new layout from the confirmed links", () => {
    expect(startingDraft(play(), puzzle, 1)).toEqual([]);
    expect(startingDraft(play(run(1, "D", "E", "B")), puzzle, 1)).toEqual(["D"]);
  });
});

describe("laying out parts", () => {
  const m = puzzle.machines[1]!;
  it("adds to the end, takes out and closes the gap, and stops when full", () => {
    let d = togglePart([], "D", m, 0);
    d = togglePart(d, "B", m, 0);
    expect(d).toEqual(["D", "B"]);
    expect(togglePart(d, "D", m, 0)).toEqual(["B"]);
    d = togglePart(d, "E", m, 0);
    expect(togglePart(d, "C", m, 0)).toEqual(["D", "B", "E"]);
  });

  it("ignores the start, unknown parts and confirmed links", () => {
    expect(togglePart([], "A", m, 0)).toEqual([]);
    expect(togglePart([], "Z", m, 0)).toEqual([]);
    expect(togglePart(["D", "B"], "D", m, 1)).toEqual(["D", "B"]);
  });

  it("never mutates the draft it was given", () => {
    const d = ["D"];
    togglePart(d, "B", m, 0);
    expect(d).toEqual(["D"]);
  });
});

describe("paws", () => {
  it("gives three per machine, capped by the host", () => {
    expect(pawsOf(puzzle, MAX)).toBe(PAWS);
    expect(pawsOf({ ...puzzle, machines: [...puzzle.machines, machine({}, 3)] }, MAX)).toBe(9);
    expect(pawsOf(puzzle, 4)).toBe(4);
  });
});

describe("results", () => {
  it("is Purrfect with one run per machine", () => {
    expect(resultOf(play(RIGHT0, RIGHT1), puzzle, MAX)).toEqual({
      outcome: "won",
      tries: 2,
      score: 100,
      perfect: true,
      scoreLabel: "2 runs · par 2",
      shareBody: `⚙️🟪\n⚙️🟪\n${"🐾".repeat(PAWS - 2)}`,
    });
  });

  it("steps the score down to 40 on the last paw", () => {
    expect(resultOf(play(RIGHT0, MISSES[0]!, RIGHT1), puzzle, MAX)).toMatchObject({ score: 85, tries: 3, perfect: false });
    const last = resultOf(play(RIGHT0, ...MISSES.slice(0, PAWS - 2), RIGHT1), puzzle, MAX)!;
    expect(last).toMatchObject({ outcome: "won", score: 40, tries: PAWS, scoreLabel: `${PAWS} runs · par 2` });
    expect(last.shareBody.split("\n").at(-1)).toBe("🙀");
  });

  it("clears with more than half the machines working, scoring below 40", () => {
    expect([1, 2, 3].map((solved) => scoreOf(9, 9, solved, 3))).toEqual([0, 20, 40]);
    expect([1, 2, 3].map(clearLine)).toEqual([1, 2, 2]);
    expect(scoreOf(8, 8, 3, 4)).toBe(20);
    expect(scoreOf(8, 8, 1, 2)).toBe(0);
  });

  it("is lost when the paws run out with half the machines or fewer working", () => {
    expect(statusOf(play(RIGHT0, ...MISSES.slice(0, PAWS - 2)), puzzle, MAX)).toBe("playing");
    const state = play(RIGHT0, ...MISSES.slice(0, PAWS - 1));
    expect(statusOf(state, puzzle, MAX)).toBe("lost");
    const result = resultOf(state, puzzle, MAX)!;
    expect(result).toMatchObject({ outcome: "lost", tries: PAWS, score: 0, perfect: false, scoreLabel: "Out of tries" });
    expect(result.shareBody).toBe(`⚙️🟪\n⚙️${"⬛".repeat(PAWS - 1)}\n😼`);
  });

  it("keeps labels short and share text spoiler-free and emoji-only", () => {
    const { shareBody, scoreLabel } = resultOf(play(RIGHT0, RIGHT1), puzzle, MAX)!;
    expect(scoreLabel.length).toBeLessThanOrEqual(80);
    expect(scoreLabel).not.toMatch(/\n|\p{Extended_Pictographic}/u);
    expect(shareBody.length).toBeLessThanOrEqual(600);
    expect(shareBody).toMatch(/^[\p{Extended_Pictographic}\uFE0F \n]+$/u);
  });

  it("has no result while playing", () => {
    expect(resultOf(play(RIGHT0), puzzle, MAX)).toBeNull();
  });
});

describe("restoreState", () => {
  it("drops junk, wasted runs and anything after the end", () => {
    expect(restoreState(null, puzzle, MAX)).toEqual({ runs: [], drafts: [[], []] });
    expect(restoreState({ runs: "x" }, puzzle, MAX)).toEqual({ runs: [], drafts: [[], []] });
    const saved = { runs: [run(0, "C", "B"), run(0, "C", "B"), { machine: 0 }, RIGHT0, run(0, "B", "D"), RIGHT1, run(1, "D", "B", "E")] };
    expect(restoreState(saved, puzzle, MAX)).toEqual({ runs: [run(0, "C", "B"), RIGHT0, RIGHT1] });
  });

  it("keeps a valid draft and rebuilds one that drops a confirmed link", () => {
    const state = { runs: [run(1, "D", "E", "B")] };
    expect(restoreState({ ...state, drafts: [["C"], ["D", "B"]] }, puzzle, MAX).drafts).toEqual([["C"], ["D", "B"]]);
    expect(restoreState({ ...state, drafts: [["C", "C"], ["B"]] }, puzzle, MAX).drafts).toEqual([[], ["D"]]);
  });

  it("copies arrays so later edits can't rewrite them", () => {
    const links = ["C", "B"];
    const state = restoreState({ runs: [{ machine: 0, links }] }, puzzle, MAX);
    links[0] = "B";
    expect(state.runs[0]!.links[0]).toBe("C");
  });
});
