import { describe, expect, it } from "vitest";
import {
  type Board,
  checkPounce,
  checkScratch,
  editDistance,
  isMatch,
  leaks,
  normalize,
  parsePuzzle,
  restoreState,
  resultOf,
  scoreOf,
  shareBody,
  type State,
  statusOf,
  tokenize,
} from "./logic";

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles.filter((p) => p.game === "scratch-off"));
/** The first scheduled Scratch Off puzzle. */
const day = scheduled[0]!;

const source = {
  title: "Catnip",
  url: "https://en.wikipedia.org/w/index.php?title=Catnip&oldid=1",
  revisionId: 1,
  revisionDate: "2026-01-01",
  license: "CC BY-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  changes: "Words covered with stickers.",
};
const raw = {
  text: "{{Catnip}} is a {herb} in the {mint} family that many {cats} adore. {{It}} grows in {Europe}.",
  answer: "Catnip",
  aliases: ["Nepeta cataria", "catmint"],
  source,
};
const board = parsePuzzle(raw)!;
const MAX = 5;

const scratch = (blank: number) => ({ kind: "scratch" as const, blank });
const pounce = (guess: string) => ({ kind: "pounce" as const, guess });
const play = (...actions: State["actions"]): State => ({ actions });

describe("markup and validation", () => {
  it("splits text, blanks and locked answer mentions in reading order", () => {
    expect(board.blanks).toEqual(["herb", "mint", "cats", "Europe"]);
    expect(board.tokens.filter((t) => t.kind === "answer").map((t) => t.text)).toEqual(["Catnip", "It"]);
    expect(board.tokens.map((t) => (t.kind === "blank" ? t.index : -1)).filter((i) => i >= 0)).toEqual([0, 1, 2, 3]);
  });

  it.each(["a {b c", "a } b", "{{x}", "{}", "a {{ }} b", "{a {b} c}"])("rejects malformed markup %j", (text) => {
    expect(tokenize(text)).toBeNull();
  });

  it("rejects payloads without an answer mention, too few blanks, or a bad source", () => {
    expect(parsePuzzle({ ...raw, text: "A {herb} in the {mint} family for {cats}." })).toBeNull();
    expect(parsePuzzle({ ...raw, text: "{{Catnip}} is a {herb}." })).toBeNull();
    expect(parsePuzzle({ ...raw, source: { ...source, url: "javascript:alert(1)" } })).toBeNull();
    expect(parsePuzzle({ ...raw, source: { ...source, revisionDate: "yesterday" } })).toBeNull();
    expect(parsePuzzle({ ...raw, aliases: "catmint" })).toBeNull();
    expect(parsePuzzle(null)).toBeNull();
  });
});

describe("forgiving guesses", () => {
  it.each(["catnip", "  CATNIP ", "The Catnip", "cat-nip", "Cat nip", "catnips", "catnpi", "Népeta Catária", "catmint"])(
    "accepts %j",
    (guess) => expect(isMatch(guess, board.puzzle)).toBe(true),
  );
  it.each(["cat", "catnap mint", "mint", "", "   ", "dognip!"])("rejects %j", (guess) => {
    expect(isMatch(guess, board.puzzle)).toBe(false);
  });
  it("forgives no typos on short names, so near neighbours don't count", () => {
    const short = parsePuzzle({ ...raw, answer: "Mars", aliases: [] })!;
    expect(isMatch("mars", short.puzzle)).toBe(true);
    expect(isMatch("mary", short.puzzle)).toBe(false);
    const country = parsePuzzle({ ...raw, answer: "Australia", aliases: [] })!;
    expect(isMatch("Austria", country.puzzle)).toBe(false);
  });
  it("counts adjacent swaps as one edit", () => {
    expect(editDistance("platypus", "playtpus")).toBe(1);
    expect(normalize("Ernő Rubik’s Cube")).toBe("erno rubiks cube");
  });
});

describe("moves and status", () => {
  it("wins on a correct pounce and loses when the paws run out", () => {
    expect(statusOf(play(scratch(0), pounce("mint")), board, MAX)).toBe("playing");
    expect(statusOf(play(scratch(0), pounce("catnip")), board, MAX)).toBe("won");
    const lost = play(...Array.from({ length: MAX }, (_, i) => pounce(`wrong ${i}`)));
    expect(statusOf(lost, board, MAX)).toBe("lost");
  });

  it("keeps the last paw for a pounce and refuses repeat scratches", () => {
    expect(checkScratch(play(), board, MAX, 1)).toBe("ok");
    expect(checkScratch(play(scratch(1)), board, MAX, 1)).toBe("already");
    expect(checkScratch(play(), board, MAX, 4)).toBe("invalid");
    const fourSpent = play(scratch(0), scratch(1), scratch(2), pounce("a"));
    expect(checkScratch(fourSpent, board, MAX, 3)).toBe("last-paw");
    expect(checkPounce(fourSpent, board, MAX, "catnip")).toBe("ok");
  });

  it("turns away empty and repeated pounces before they cost a paw", () => {
    const s = play(pounce("Mint"));
    expect(checkPounce(s, board, MAX, "  ")).toBe("empty");
    expect(checkPounce(s, board, MAX, "the MINT")).toBe("repeat");
    expect(checkPounce(s, board, MAX, "x".repeat(81))).toBe("too-long");
    expect(checkPounce(play(pounce("catnip")), board, MAX, "sage")).toBe("over");
  });
});

describe("scoring", () => {
  it("is purrfect only for a pounce before any scratch", () => {
    expect(scoreOf(play(pounce("catnip")), board, MAX)).toEqual({
      score: 100,
      perfect: true,
      scoreLabel: "Pounced in 1/5 · no scratches!",
    });
  });

  it("steps down linearly to 40 on the last paw", () => {
    const won = (used: number) =>
      play(...Array.from({ length: used - 1 }, (_, i) => (i < 3 ? scratch(i) : pounce(`miss ${i}`))), pounce("catnip"));
    expect([1, 2, 3, 4, 5].map((n) => scoreOf(won(n), board, MAX).score)).toEqual([100, 85, 70, 55, 40]);
    expect(scoreOf(won(3), board, MAX)).toMatchObject({ perfect: false, scoreLabel: "Pounced in 3/5 · 2 scratches" });
    expect(scoreOf(play(pounce("sage"), pounce("catnip")), board, MAX).scoreLabel).toBe("Pounced in 2/5 · no scratches");
  });

  it("scores a miss as zero and reports it as lost", () => {
    const lost = play(scratch(0), scratch(1), ...Array.from({ length: 3 }, (_, i) => pounce(`miss ${i}`)));
    expect(resultOf(lost, board, MAX)).toMatchObject({ outcome: "lost", tries: 5, score: 0, perfect: false });
    expect(resultOf(lost, board, MAX).scoreLabel).toBe("Out of paws · X/5");
  });

  it("shares the sticker pattern and pounces without naming any word", () => {
    const s = play(scratch(2), pounce("sage"), pounce("catnip"));
    expect(shareBody(s, board, MAX)).toBe("🐾🐾🟧🐾\nPounces ⬛🟪");
    const lost = play(...Array.from({ length: MAX }, (_, i) => pounce(`miss ${i}`)));
    expect(shareBody(lost, board, MAX)).toMatch(/😿$/);
    for (const text of [shareBody(s, board, MAX), scoreOf(s, board, MAX).scoreLabel]) {
      expect(text.toLowerCase()).not.toMatch(/catnip|herb|mint|cats|europe/);
    }
  });
});

describe("restoring saved state", () => {
  it("drops junk, duplicates and anything after the game ended", () => {
    const saved = {
      actions: [
        scratch(1),
        scratch(1),
        { kind: "scratch", blank: 99 },
        pounce("  "),
        pounce("sage"),
        pounce("Sage"),
        "junk",
        pounce("catnip"),
        scratch(2),
      ],
    };
    expect(restoreState(saved, board, MAX)).toEqual(play(scratch(1), pounce("sage"), pounce("catnip")));
    expect(restoreState(null, board, MAX)).toEqual(play());
    expect(restoreState({ actions: "nope" }, board, MAX)).toEqual(play());
  });
});

describe("today's puzzle", () => {
  const today = parsePuzzle(day.puzzle) as Board;

  it("is a valid board for this game", () => {
    expect(day.game).toBe("scratch-off");
    expect(today).not.toBeNull();
    expect(today.blanks.length).toBe(24);
  });

  it("never shows the answer outside its locked stickers", () => {
    expect(leaks(today)).toEqual([]);
    expect(leaks(parsePuzzle({ ...raw, text: "{{Catnip}} or catmint is a {herb} {mint} {cats}." })!)).toEqual(["catmint"]);
    expect(leaks(parsePuzzle({ ...raw, text: "{{Catnip}} is a {Nepeta cataria} {herb} {mint}." })!)).toEqual(["Nepeta cataria"]);
  });

  it("accepts the common names and refuses its close relatives", () => {
    for (const g of ["platypus", "Duck-billed Platypus", "platypusses", "platypi", "playtpus"]) {
      expect(isMatch(g, today.puzzle), g).toBe(true);
    }
    for (const g of ["echidna", "monotreme", "Ornithorhynchus", "otter", "beaver", "duck", "water vole", "mole"]) {
      expect(isMatch(g, today.puzzle), g).toBe(false);
    }
  });
});
