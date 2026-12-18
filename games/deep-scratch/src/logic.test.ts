import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import puzzleJson from "../data/puzzle.json";
import {
  buildLookup,
  DEEP_POINTS,
  formatViews,
  isValidPuzzle,
  judge,
  MIN_POINTS,
  missedDeepCuts,
  pointsTable,
  type Pounce,
  pounceFor,
  type Puzzle,
  restoreState,
  scoreLabel,
  shareBody,
  type State,
  statusOf,
  summarize,
} from "./logic";

const MAX = 8;
const puzzle = puzzleJson as unknown as Puzzle;
const table = buildLookup(puzzle);
const points = pointsTable(puzzle);
const indexOf = (name: string) => puzzle.answers.findIndex((a) => a.name === name);
const pointsOf = (name: string) => points[indexOf(name)]!;

/** Play `inputs` in order, recording only what spends a paw, like the game does. */
function play(inputs: string[]): State {
  const state: State = { pounces: [] };
  for (const input of inputs) {
    if (statusOf(state, puzzle, MAX) !== "playing") break;
    const p = pounceFor(judge(state, puzzle, table, input));
    if (p) state.pounces.push(p);
  }
  return state;
}

/** UN members with left-hand traffic per Wikipedia's "Left- and right-hand traffic" table (2026-12-16). */
const WIKIPEDIA_LHT = [
  "Antigua and Barbuda", "Australia", "The Bahamas", "Bangladesh", "Barbados", "Bhutan", "Botswana", "Brunei",
  "Cyprus", "Dominica", "Eswatini", "Fiji", "Grenada", "Guyana", "India", "Indonesia", "Ireland", "Jamaica", "Japan",
  "Kenya", "Kiribati", "Lesotho", "Malawi", "Malaysia", "Maldives", "Malta", "Mauritius", "Mozambique", "Namibia",
  "Nauru", "Nepal", "New Zealand", "Pakistan", "Papua New Guinea", "Saint Kitts and Nevis", "Saint Lucia",
  "Saint Vincent and the Grenadines", "Samoa", "Seychelles", "Singapore", "Solomon Islands", "South Africa",
  "Sri Lanka", "Suriname", "Tanzania", "Thailand", "Timor-Leste", "Tonga", "Trinidad and Tobago", "Tuvalu", "Uganda",
  "United Kingdom", "Zambia", "Zimbabwe",
];

describe("today's list", () => {
  it("is a valid puzzle", () => {
    expect(isValidPuzzle(puzzle)).toBe(true);
  });

  it("matches Wikipedia's 54 UN members that drive on the left", () => {
    expect(puzzle.answers.map((a) => a.name).sort()).toEqual([...WIKIPEDIA_LHT].sort());
  });

  it("knows the other 139 UN members as wrong answers", () => {
    expect(puzzle.others.filter((o) => o.costly)).toHaveLength(139);
    expect(puzzle.others.filter((o) => o.costly).every((o) => o.note === "drives on the right")).toBe(true);
  });

  it("is scheduled in a day with exactly this payload", () => {
    const dir = join(dirname(fileURLToPath(import.meta.url)), "../../../content/daily");
    const scheduled = readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .flatMap((f) => (JSON.parse(readFileSync(join(dir, f), "utf8")) as { puzzles: { game: string; puzzle: unknown }[] }).puzzles)
      .filter((p) => p.game === "deep-scratch");
    expect(scheduled.map((p) => p.puzzle)).toContainEqual(puzzleJson);
  });

  it("resolves every name and alias to its own place", () => {
    puzzle.answers.forEach((a, i) => {
      for (const text of [a.name, ...a.aliases]) {
        expect(judge({ pounces: [] }, puzzle, table, text)).toMatchObject({ kind: "hit", answer: i, fuzzy: false });
      }
    });
    puzzle.others.forEach((o, i) => {
      for (const text of [o.name, ...o.aliases]) {
        expect(judge({ pounces: [] }, puzzle, table, text)).toMatchObject({ kind: o.costly ? "wrong" : "excluded", other: i });
      }
    });
  });
});

describe("matching what players type", () => {
  const verdict = (input: string) => judge({ pounces: [] }, puzzle, table, input);
  const hit = (input: string, name: string) => expect(verdict(input)).toMatchObject({ kind: "hit", answer: indexOf(name) });
  const wrong = (input: string, name: string) =>
    expect(verdict(input)).toMatchObject({ kind: "wrong", other: puzzle.others.findIndex((o) => o.name === name) });

  it("accepts common names, short forms and parts", () => {
    hit("england", "United Kingdom");
    hit("UK", "United Kingdom");
    hit("Northern Ireland", "United Kingdom");
    hit("st kitts", "Saint Kitts and Nevis");
    hit("St. Vincent & the Grenadines", "Saint Vincent and the Grenadines");
    hit("trinidad", "Trinidad and Tobago");
    hit("bahamas", "The Bahamas");
    hit("East Timor", "Timor-Leste");
    hit("Swaziland", "Eswatini");
    hit("PNG", "Papua New Guinea");
  });

  it("forgives typos without confusing neighbours", () => {
    expect(verdict("Mozambiqe")).toMatchObject({ kind: "hit", answer: indexOf("Mozambique"), fuzzy: true });
    hit("Australa", "Australia");
    hit("Seychelle", "Seychelles");
    wrong("Austria", "Austria");
    wrong("Niger", "Niger");
    wrong("Guinea", "Guinea");
    wrong("Dominican Republic", "Dominican Republic");
    hit("Dominica", "Dominica");
  });

  it("charges for the classic traps", () => {
    for (const trap of ["Canada", "Belize", "Vanuatu", "Ghana", "Nigeria", "Myanmar", "Burma", "Philippines", "Rwanda"]) {
      expect(verdict(trap).kind).toBe("wrong");
    }
    wrong("Côte d'Ivoire", "Ivory Coast");
    wrong("sao tome", "São Tomé and Príncipe");
  });

  it("lets territories and non-members through for free", () => {
    for (const place of ["Hong Kong", "Bermuda", "Isle of Man", "Cook Islands", "American Samoa", "Taiwan", "Kosovo"]) {
      expect(verdict(place).kind).toBe("excluded");
    }
  });

  it("doesn't guess at nonsense", () => {
    expect(verdict("").kind).toBe("unknown");
    expect(verdict("Narnia").kind).toBe("unknown");
    expect(verdict("Mal").kind).toBe("unknown");
  });

  it("treats a repeat as free", () => {
    const state = play(["Japan"]);
    expect(judge(state, puzzle, table, "nippon")).toEqual({ kind: "repeat", answer: indexOf("Japan") });
    expect(pounceFor(judge(state, puzzle, table, "nippon"))).toBeNull();
  });
});

describe("points", () => {
  it("rises as pageviews fall, from MIN_POINTS to deep cuts", () => {
    const byViews = puzzle.answers.map((a, i) => ({ views: a.views, p: points[i]! })).sort((a, b) => b.views - a.views);
    expect(byViews[0]!.p).toBe(MIN_POINTS);
    for (let i = 1; i < byViews.length; i++) expect(byViews[i]!.p).toBeGreaterThanOrEqual(byViews[i - 1]!.p);
    expect(points.filter((p) => p === DEEP_POINTS)).toHaveLength(puzzle.deepCuts);
    expect(Math.max(...points.filter((p) => p < DEEP_POINTS))).toBe(DEEP_POINTS - 1);
  });

  it("gives tied pageviews the same points", () => {
    const answers = [9, 8, 8, 7, 6, 5, 4, 3, 2, 1].map((views, i) => ({ name: `P${i}`, views, aliases: [] }));
    const tied = pointsTable({ ...puzzle, picks: 2, deepCuts: 3, answers });
    expect(tied[1]).toBe(tied[2]);
    expect(tied.slice(-3)).toEqual([DEEP_POINTS, DEEP_POINTS, DEEP_POINTS]);
  });

  it("ranks the famous low and the obscure high", () => {
    expect(pointsOf("United Kingdom")).toBe(2);
    expect(pointsOf("Japan")).toBeLessThan(5);
    expect(pointsOf("Kenya")).toBeGreaterThan(pointsOf("Ireland"));
    expect(pointsOf("Saint Vincent and the Grenadines")).toBe(DEEP_POINTS);
  });
});

describe("results", () => {
  const obvious = ["UK", "India", "Australia", "Japan", "New Zealand"];
  const deep = ["Saint Vincent", "Antigua", "Solomon Islands", "Malawi", "Tuvalu"];

  it("clears with the obvious five, but barely", () => {
    const s = summarize(play(obvious), puzzle, MAX);
    expect(s).toMatchObject({ status: "won", found: 5, perfect: false });
    expect(s.score).toBeLessThan(20);
  });

  it("is perfect only with five deep cuts", () => {
    const s = summarize(play(deep), puzzle, MAX);
    expect(s).toMatchObject({ status: "won", score: 100, perfect: true });
    const almost = summarize(play([...deep.slice(0, 4), "Samoa"]), puzzle, MAX);
    expect(almost.perfect).toBe(false);
    expect(almost.score).toBeGreaterThanOrEqual(95);
  });

  it("spends paws on wrong answers, and at eight any answer named clears it", () => {
    const state = play(["Japan", "Canada", "France", "Hong Kong", "India", "Belize", "Vanuatu", "Ghana", "Rwanda", "Kenya"]);
    expect(state.pounces).toHaveLength(MAX);
    const s = summarize(state, puzzle, MAX);
    expect(s).toMatchObject({ status: "won", found: 2, perfect: false });
    expect(s.score).toBe(Math.round(((pointsOf("Japan") + pointsOf("India")) / 100) * 100));
  });

  it("wins on the last paw", () => {
    const state = play(["Canada", "France", "Belize", "Japan", "India", "Kenya", "Fiji", "Malta"]);
    expect(statusOf(state, puzzle, MAX)).toBe("won");
    expect(state.pounces).toHaveLength(MAX);
  });

  it("labels the score on one line without emoji", () => {
    const won = summarize(play(deep), puzzle, MAX);
    expect(scoreLabel(won)).toBe("100/100 points");
    const lost = summarize(play(["Japan", "Canada", "France", "Belize", "Vanuatu", "Ghana", "Rwanda", "Nigeria"]), puzzle, MAX);
    expect(scoreLabel(lost)).toBe(`${lost.earned}/100 points`);
    expect(lost.earned).toBe(lost.score);
    for (const label of [scoreLabel(won), scoreLabel(lost)]) {
      expect(label.length).toBeLessThanOrEqual(80);
      expect(label).not.toMatch(/[\r\n]|\p{Extended_Pictographic}/u);
    }
  });

  it("shares a spoiler-free card", () => {
    const state = play(["Japan", "Canada", "Kenya", "Tuvalu", "Fiji", "Malta"]);
    const body = shareBody(state, puzzle, MAX);
    expect(body).toBe("🐾 1 deep cut, 1 paw wasted\n⬜⬛🟧🟪🟧⬜");
    expect(body.length).toBeLessThanOrEqual(600);
    for (const a of puzzle.answers) expect(body).not.toContain(a.name);
    expect(shareBody(play(deep), puzzle, MAX)).toBe("🐾 Five deep cuts. Purrfect dig.\n🟪🟪🟪🟪🟪");
  });

  it("lists the deep cuts the player missed, least-read first", () => {
    const missed = missedDeepCuts(play(["Saint Vincent", "Japan"]), puzzle, 3).map((i) => puzzle.answers[i]!.name);
    expect(missed).toEqual(["Antigua and Barbuda", "Solomon Islands", "Malawi"]);
  });
});

describe("saved state", () => {
  it("round-trips a game in progress", () => {
    const state = play(["Japan", "Canada", "Kenya"]);
    expect(restoreState(JSON.parse(JSON.stringify(state)), puzzle, MAX)).toEqual(state);
  });

  it("drops anything malformed, repeated, free or after the end", () => {
    const free = puzzle.others.findIndex((o) => !o.costly);
    const junk: unknown[] = [
      { kind: "hit", answer: 0 },
      { kind: "hit", answer: 0 },
      { kind: "hit", answer: 999 },
      { kind: "wrong", other: free },
      { kind: "wrong", other: "1" },
      "nope",
      null,
      ...[1, 2, 3, 4, 5].map((answer) => ({ kind: "hit", answer })),
    ];
    const state = restoreState({ pounces: junk }, puzzle, MAX);
    expect(state.pounces).toEqual([0, 1, 2, 3, 4].map((answer): Pounce => ({ kind: "hit", answer })));
    expect(restoreState(null, puzzle, MAX)).toEqual({ pounces: [] });
    expect(restoreState({ pounces: "x" }, puzzle, MAX)).toEqual({ pounces: [] });
  });
});

describe("puzzle validation", () => {
  it("rejects malformed payloads", () => {
    expect(isValidPuzzle(null)).toBe(false);
    expect(isValidPuzzle({ ...puzzle, answers: [{ name: "X", views: -1, aliases: [] }] })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, deepCuts: 2 })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, others: [{ name: "X", aliases: [], note: "", costly: true }] })).toBe(false);
  });
});

describe("formatViews", () => {
  it("abbreviates", () => {
    expect(formatViews(560_303)).toBe("560K");
    expect(formatViews(999_700)).toBe("1.0M");
    expect(formatViews(6_785_829)).toBe("6.8M");
    expect(formatViews(812)).toBe("812");
  });
});
