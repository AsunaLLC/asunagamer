import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { findRepeats, type KeyedPuzzle } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import levelFile from "../../../content/levels/deep-scratch.json";
import puzzleJson from "../data/puzzle.json";
import { contentKeys, OBVIOUS_MAX_SCORE, parsePuzzle, qualityProblems } from "./content";
import { buildLookup, isValidPuzzle, judge, type Puzzle, type Verdict } from "./logic";

const levels = levelFile.levels as unknown as { id: string; name: string; puzzle: Puzzle }[];
const contentDir = join(dirname(fileURLToPath(import.meta.url)), "../../../content/daily");

function queued(): Puzzle[] {
  return readdirSync(contentDir)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => (JSON.parse(readFileSync(join(contentDir, f), "utf8")) as { puzzles: { game: string; puzzle: Puzzle }[] }).puzzles)
    .filter((p) => p.game === "deep-scratch")
    .map((p) => p.puzzle);
}

describe("levels", () => {
  it("are three Deep Scratch levels with stable ids, approachable to hard", () => {
    expect(levelFile.game).toBe("deep-scratch");
    expect(levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    expect(levels.map((l) => l.name)).toEqual([
      "Approachable: Shakespeare's plays",
      "Typical: Landlocked countries",
      "Hard: Countries that border China",
    ]);
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s passes the game's puzzle validation", (_, puzzle) => {
    expect(isValidPuzzle(puzzle)).toBe(true);
    expect(() => parsePuzzle(puzzle)).not.toThrow();
    expect(puzzle.source).toBeTruthy();
  });

  it.each([["daily: drive on the left", puzzleJson as unknown as Puzzle] as const, ...levels.map((l) => [l.name, l.puzzle] as const)])(
    "%s passes the quality gate",
    (_, puzzle) => {
      expect(qualityProblems(puzzle)).toEqual([]);
    },
  );

  it("never repeat the queued daily's answer or content", () => {
    const keyed: KeyedPuzzle[] = [...queued(), ...levels.map((l) => l.puzzle)].map((p, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: "deep-scratch",
      keys: contentKeys(p),
    }));
    expect(findRepeats(keyed)).toEqual([]);
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s resolves every name and alias to its own entry", (_, puzzle) => {
    const table = buildLookup(puzzle);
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

function verdicts(index: number) {
  const puzzle = levels[index]!.puzzle;
  const table = buildLookup(puzzle);
  const name = (v: Verdict) =>
    v.kind === "hit" || v.kind === "repeat"
      ? puzzle.answers[v.answer]!.name
      : v.kind === "wrong" || v.kind === "excluded"
        ? `${puzzle.others[v.other]!.name} ${puzzle.others[v.other]!.note}`
        : v.kind;
  return (input: string) => {
    const v = judge({ pounces: [] }, puzzle, table, input);
    return `${v.kind}: ${name(v)}`;
  };
}

describe("Shakespeare's plays", () => {
  const say = verdicts(0);
  it("accepts short forms, numerals and typos", () => {
    expect(say("The Scottish Play")).toBe("hit: Macbeth");
    expect(say("Midsummer")).toBe("hit: A Midsummer Night's Dream");
    expect(say("henry 6 part 2")).toBe("hit: Henry VI, Part 2");
    expect(say("2 Henry IV")).toBe("hit: Henry IV, Part 2");
    expect(say("Henry IV pt 1")).toBe("hit: Henry IV, Part 1");
    expect(say("Richard 3")).toBe("hit: Richard III");
    expect(say("Romeo & Juliet")).toBe("hit: Romeo and Juliet");
    expect(say("Taming of the Shrew")).toBe("hit: The Taming of the Shrew");
    expect(say("Love's Labor's Lost")).toBe("hit: Love's Labour's Lost");
    expect(say("Coriolanus")).toBe("hit: Coriolanus");
    expect(say("Othelo")).toBe("hit: Othello");
  });
  it("charges for plays by other writers", () => {
    expect(say("Doctor Faustus")).toBe("wrong: The Tragical History of Doctor Faustus is by Christopher Marlowe");
    expect(say("Edward II")).toBe("wrong: Edward II is by Christopher Marlowe");
    expect(say("Volpone")).toBe("wrong: Volpone is by Ben Jonson");
    expect(say("Rosencrantz and Guildenstern Are Dead")).toBe("wrong: Rosencrantz and Guildenstern Are Dead is by Tom Stoppard");
    expect(say("West Side Story")).toMatch(/^wrong: West Side Story is a musical/);
    expect(say("Electra")).toMatch(/^wrong: Electra is by (Sophocles|Euripides), and another by (Sophocles|Euripides)$/);
  });
  it("nudges for free on poems, doubtful plays and split plays", () => {
    expect(say("Venus and Adonis")).toBe("excluded: Venus and Adonis is a Shakespeare poem, not a play");
    expect(say("Sonnets")).toMatch(/^excluded: .* is a Shakespeare poem/);
    expect(say("Edward III")).toBe("excluded: Edward III isn't one of the usual 38 plays");
    expect(say("Henry VI")).toBe("excluded: Henry VI comes in three parts: name Part 1, 2 or 3");
    expect(say("Henry IV")).toBe("excluded: Henry IV comes in two parts: name Part 1 or Part 2");
  });
});

describe("Landlocked countries", () => {
  const say = verdicts(1);
  it("counts landlocked members, the Caspian five included", () => {
    for (const c of ["Bolivia", "Paraguay", "Czechia", "Kazakhstan", "Azerbaijan", "Turkmenistan", "Macedonia", "Swaziland"]) {
      expect(say(c)).toMatch(/^hit: /);
    }
  });
  it("charges for the coastal traps", () => {
    for (const c of ["Bosnia", "DR Congo", "Jordan", "Iraq", "Slovenia", "Peru", "Georgia", "Iran", "Russia"]) {
      expect(say(c)).toMatch(/reaches the sea$/);
    }
  });
  it("lets landlocked non-members through for free", () => {
    expect(say("Vatican")).toBe("excluded: Vatican City is landlocked, but isn't a UN member state");
    expect(say("Kosovo")).toBe("excluded: Kosovo is landlocked, but isn't a UN member state");
  });
});

describe("Countries that border China", () => {
  const say = verdicts(2);
  it("counts all 14 land neighbours", () => {
    for (const c of ["Burma", "North Korea", "Laos", "Kyrgyzstan", "Tajikistan", "Bhutan", "Vietnam", "Russia"]) {
      expect(say(c)).toMatch(/^hit: /);
    }
  });
  it("charges for sea-only and near neighbours", () => {
    expect(say("Japan")).toBe("wrong: Japan only shares a sea border with China");
    expect(say("South Korea")).toBe("wrong: South Korea only shares a sea border with China");
    for (const c of ["Thailand", "Bangladesh", "Uzbekistan", "Cambodia", "Iran", "Turkmenistan"]) {
      expect(say(c)).toMatch(/doesn't border China by land$/);
    }
  });
  it("nudges for free on China itself, its SARs, Taiwan and plain 'Korea'", () => {
    expect(say("China")).toBe("excluded: China is China itself");
    expect(say("Hong Kong")).toBe("excluded: Hong Kong is part of China");
    expect(say("Taiwan")).toBe("excluded: Taiwan isn't a UN member state");
    expect(say("Korea")).toBe("excluded: Korea is two countries: name North or South");
  });
});

describe("quality gate", () => {
  const base = levels[2]!.puzzle;

  it("rejects a name that another entry has taken", () => {
    const others = base.others.map((o) => (o.name === "Thailand" ? { ...o, aliases: [...o.aliases, "Laos"] } : o));
    expect(qualityProblems({ ...base, others })).toContain('"Laos" (Thailand) is taken by Laos');
  });

  it("rejects a list where the famous answers already score well", () => {
    const answers = base.answers.map((a) => ({ ...a, views: 1000 }));
    expect(qualityProblems({ ...base, answers })[0]).toMatch(new RegExp(`score 100/100; they should score under ${OBVIOUS_MAX_SCORE}$`));
  });

  it("rejects a list with too few traps", () => {
    const others = base.others.map((o, i) => (i >= 10 ? { ...o, costly: false } : o));
    const traps = others.filter((o) => o.costly).length;
    expect(qualityProblems({ ...base, others })).toContain(`only ${traps} wrong answers cost a try; need at least 20`);
  });
});
