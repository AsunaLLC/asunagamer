import twitter from "twitter-text";
import { describe, expect, it } from "vitest";
import type { PuzzleResult } from "./results";
import {
  buildDayShareText,
  buildSpinShareText,
  SHARE_TIER_EMOJI,
  shareMeterBar,
  shareVerdict,
  shortShareScore,
  X_POST_LIMIT,
  xWeightedLength,
} from "./share";

const URL = "https://purrhaps.io/";

const done = (slot: number, score: number, scoreLabel: string, outcome: "won" | "lost" = "won"): PuzzleResult => ({
  puzzleNumber: 5,
  slot,
  gameId: `g${slot}`,
  outcome,
  tries: 1,
  maxTries: 4,
  shareBody: "a game's own card, never shared",
  score,
  scoreLabel,
  perfect: score === 100,
  completedAt: "2026-12-28T10:00:00Z",
});

type Puzzle = [title: string, score: number, label: string, outcome?: "won" | "lost"];
const dayNumbered = (puzzleNumber: number, ...puzzles: Puzzle[]) =>
  buildDayShareText({
    siteName: "Purrhaps",
    puzzleNumber,
    entries: puzzles.map(([title, score, label, outcome], i) => ({ title, result: done(i + 1, score, label, outcome) })),
    url: URL,
  });
const day = (...puzzles: Puzzle[]) => dayNumbered(5, ...puzzles);

/** X's own count (twitter-text, the library X uses), which must agree with ours. */
const xCount = (text: string) => twitter.parseTweet(text).weightedLength;

describe("xWeightedLength", () => {
  it("counts what X counts: links 23, Latin 1, emoji and CJK 2, line breaks 1", () => {
    for (const text of [
      "Purrhaps #5 · 183/300",
      "🟧🟧🟧🟧🟧⬜🐱⬜⬜⬜",
      "🟪 Shedding Season · Solved in 1/4\n❌ Purrjury · Out of tries",
      `Beat Mewtex by 34\n${URL}`,
      "https://staging.purrhaps.io/ and https://purrhaps.io/play/?n=12",
      "Ça va – “quotes” … 猫の勝ち ½",
      ...Object.values(SHARE_TIER_EMOJI),
    ]) {
      expect(xWeightedLength(text), text).toBe(xCount(text));
    }
  });

  it("never counts less than X for emoji sequences it doesn't parse", () => {
    for (const text of ["✖️", "👩‍👩‍👧", "🏳️‍🌈 flag"]) expect(xWeightedLength(text)).toBeGreaterThanOrEqual(xCount(text));
  });
});

describe("shareMeterBar", () => {
  const bar = (total: number, tier: "purrfect" | "great" | "good" | "cleared" | "missed" = "good") =>
    shareMeterBar({ total, max: 300, target: 200, tier });

  it("fills nine squares in the day's colour, with Mewtex at 200", () => {
    expect(bar(183)).toBe("🟧🟧🟧🟧🟧⬜🐱⬜⬜⬜");
    expect(bar(250, "great")).toBe("🟩🟩🟩🟩🟩🟩🐱🟩🟩⬜");
    expect(bar(300, "purrfect")).toBe("🟪🟪🟪🟪🟪🟪🐱🟪🟪🟪");
  });

  it("never shows reaching Mewtex short of 200, nor a full bar short of 300", () => {
    expect(bar(199)).toBe("🟧🟧🟧🟧🟧⬜🐱⬜⬜⬜");
    expect(bar(200)).toBe("🟧🟧🟧🟧🟧🟧🐱⬜⬜⬜");
    expect(bar(201)).toBe("🟧🟧🟧🟧🟧🟧🐱⬜⬜⬜");
    expect(bar(234)).toBe("🟧🟧🟧🟧🟧🟧🐱🟧⬜⬜");
    expect(bar(299, "great")).toBe("🟩🟩🟩🟩🟩🟩🐱🟩🟩⬜");
  });

  it("shows nothing for 0 and one square for any points", () => {
    expect(bar(0, "missed")).toBe("⬜⬜⬜⬜⬜⬜🐱⬜⬜⬜");
    expect(bar(1, "cleared")).toBe("🟨⬜⬜⬜⬜⬜🐱⬜⬜⬜");
  });
});

describe("shareVerdict", () => {
  it("says how far over or short of Mewtex, and handles his exact mark", () => {
    expect(shareVerdict({ total: 183, target: 200, purrfect: false })).toBe("17 short of Mewtex");
    expect(shareVerdict({ total: 0, target: 200, purrfect: false })).toBe("200 short of Mewtex");
    expect(shareVerdict({ total: 200, target: 200, purrfect: false })).toBe("Beat Mewtex, right on 200");
    expect(shareVerdict({ total: 234, target: 200, purrfect: false })).toBe("Beat Mewtex by 34");
    expect(shareVerdict({ total: 300, target: 200, purrfect: true })).toBe("Purrfect day! Beat Mewtex by 100");
  });
});

describe("shortShareScore", () => {
  it("drops the note, then the unit; short lines stay as they are", () => {
    expect(shortShareScore("9 jumps (Purrfect in 7)")).toBe("9 jumps");
    expect(shortShareScore("21/24 placements")).toBe("21/24");
    expect(shortShareScore("87.5% accuracy")).toBe("87.5%");
    for (const line of ["9 jumps", "21/24", "Score 90", "Solved in 1/4", "Out of tries", "Gave up", "3 out of place"]) {
      expect(shortShareScore(line)).toBeNull();
    }
  });
});

/** The five samples the owner reviews, exactly, with X's count. */
describe("buildDayShareText", () => {
  it("a typical day", () => {
    const text = day(["Purrlap", 88, "21/24 placements"], ["Shedding Season", 100, "Solved in 1/4"], ["Purrjury", 0, "Out of tries", "lost"]);
    expect(text).toBe(
      [
        "Purrhaps #5 · 188/300",
        "🟧🟧🟧🟧🟧⬜🐱⬜⬜⬜",
        "",
        "🟩 Purrlap · 21/24 placements",
        "🟪 Shedding Season · Solved in 1/4",
        "❌ Purrjury · Out of tries",
        "",
        "12 short of Mewtex",
        URL,
      ].join("\n"),
    );
    expect(xCount(text)).toBe(xWeightedLength(text));
    expect(xCount(text)).toBe(179);
  });

  it("all Purrfect", () => {
    const text = day(["Time Warp", 100, "Score 100"], ["Price Check", 100, "100.0% accuracy"], ["Purrhop", 100, "7 jumps (Purrfect in 7)"]);
    expect(text).toBe(
      [
        "Purrhaps #5 · 300/300",
        "🟪🟪🟪🟪🟪🟪🐱🟪🟪🟪",
        "",
        "🟪 Time Warp · Score 100",
        "🟪 Price Check · 100.0% accuracy",
        "🟪 Purrhop · 7 jumps (Purrfect in 7)",
        "",
        "Purrfect day! Beat Mewtex by 100",
        URL,
      ].join("\n"),
    );
    expect(xCount(text)).toBe(196);
  });

  it("all missed: a cross per puzzle and an empty meter", () => {
    const text = day(["Odd One Out", 0, "Out of tries", "lost"], ["Ricochet", 0, "Out of tries", "lost"], ["Catwalk", 0, "Gave up", "lost"]);
    expect(text).toBe(
      [
        "Purrhaps #5 · 0/300",
        "⬜⬜⬜⬜⬜⬜🐱⬜⬜⬜",
        "",
        "❌ Odd One Out · Out of tries",
        "❌ Ricochet · Out of tries",
        "❌ Catwalk · Gave up",
        "",
        "200 short of Mewtex",
        URL,
      ].join("\n"),
    );
    expect(xCount(text)).toBe(164);
  });

  it("just over 200", () => {
    const text = day(["Fat Cat", 70, "70/100 points"], ["Shelf Esteem", 72, "72% accuracy"], ["Tabby of Contents", 60, "4/6 cards"]);
    expect(text).toBe(
      [
        "Purrhaps #5 · 202/300",
        "🟧🟧🟧🟧🟧🟧🐱⬜⬜⬜",
        "",
        "🟧 Fat Cat · 70/100 points",
        "🟧 Shelf Esteem · 72% accuracy",
        "🟧 Tabby of Contents · 4/6 cards",
        "",
        "Beat Mewtex by 2",
        URL,
      ].join("\n"),
    );
    expect(xCount(text)).toBe(176);
  });

  /**
   * Every game's longest result line (from each game's label call, with numbers at their widest),
   * so any three of them fit whole. A game whose lines get longer belongs here.
   */
  const LONGEST: Record<string, string> = {
    "Biscuit Beat": "100% on the beat",
    Catwalk: "12 tries (Purrfect in 1)",
    "Common Thread": "100/100 points",
    Purrsona: "Solved in 10/10",
    "Fat Cat": "100/100 points",
    Purrflip: "999 flips (Purrfect in 99)",
    Purrhop: "999 jumps (Purrfect in 99)",
    Littermates: "100/100 points",
    "Milk Measure": "999 moves (Purrfect in 99)",
    "Odd One Out": "12/12 misfits",
    "Price Check": "100.0% accuracy",
    Purrcession: "100% accuracy",
    Purrjury: "999 sniffs (Purrfect in 99)",
    Purrlap: "24/24 placements",
    Ranked: "Score 100",
    Ricochet: "12/12 paw prints",
    "Sell the Mews": "100% of best run",
    "Shedding Season": "Solved in 10/10",
    "Shelf Esteem": "100% accuracy",
    Slippurry: "999 dashes (Purrfect in 99)",
    Purrcel: "999 moves (Purrfect in 99)",
    "Tabby of Contents": "6/6 cards",
    "Time Warp": "Score 100",
    "Wiki Pulse": "100/100 points",
  };

  it("the longest possible day: any three games' longest lines fit whole, with room to spare", () => {
    const games = Object.entries(LONGEST);
    expect(games).toHaveLength(24);
    // All Purrfect writes the longest header (300/300) and verdict; day 99999 is centuries away.
    const line = ([title, label]: [string, string]): Puzzle => [title, 100, label];
    let longest = { text: "", weight: 0 };
    for (let a = 0; a < games.length; a++) {
      for (let b = a + 1; b < games.length; b++) {
        for (let c = b + 1; c < games.length; c++) {
          const text = dayNumbered(99999, line(games[a]!), line(games[b]!), line(games[c]!));
          const weight = xWeightedLength(text);
          if (weight > longest.weight) longest = { text, weight };
        }
      }
    }
    // Nothing was shortened: every line is whole.
    for (const [title, label] of games) if (longest.text.includes(title)) expect(longest.text).toContain(`${title} · ${label}`);
    expect(longest.weight).toBe(xCount(longest.text));
    expect(longest.weight).toBeLessThanOrEqual(X_POST_LIMIT);
    expect(longest.text).toBe(
      [
        "Purrhaps #99999 · 300/300",
        "🟪🟪🟪🟪🟪🟪🐱🟪🟪🟪",
        "",
        "🟪 Milk Measure · 999 moves (Purrfect in 99)",
        "🟪 Purrjury · 999 sniffs (Purrfect in 99)",
        "🟪 Slippurry · 999 dashes (Purrfect in 99)",
        "",
        "Purrfect day! Beat Mewtex by 100",
        URL,
      ].join("\n"),
    );
    expect(longest.weight).toBe(235);
  });

  it("shortens anything longer in order (scores, then leaves them out, then titles) and keeps the total, verdict and link", () => {
    const long = (n: number) => `${n}/10 ${"very long unit words ".repeat(4).trim()}`;
    const titles = ["A Rather Long Game Title", "Another Long Game Title", "The Third Long Game Title"];
    const shortened = day([titles[0]!, 70, long(7)], [titles[1]!, 80, long(8)], [titles[2]!, 90, `9 ${"steps ".repeat(12).trim()} (Purrfect in 2)`]);
    expect(xWeightedLength(shortened)).toBeLessThanOrEqual(X_POST_LIMIT);
    expect(shortened).toContain("Purrhaps #5 · 240/300");
    expect(shortened).toContain("Beat Mewtex by 40");
    expect(shortened.split("\n").at(-1)).toBe(URL);
    // The longest lines went first: two counts lost their units, the third kept its note-less count.
    expect(shortened).toContain("🟧 A Rather Long Game Title · 7/10");
    expect(shortened).toContain("🟩 Another Long Game Title · 8/10");

    // Labels at the protocol's 80 characters, and titles nobody would choose: scores go, then titles shorten.
    const huge = `${"Long ".repeat(30).trim()} Title`;
    const unit = (n: number) => `${n} ${"x".repeat(60)} (Purrfect in ${n})`;
    const cut = day([huge, 100, unit(1)], [huge, 100, unit(2)], [huge, 100, unit(3)]);
    const weight = xWeightedLength(cut);
    expect(weight).toBe(xCount(cut));
    expect(weight).toBeLessThanOrEqual(X_POST_LIMIT);
    expect(weight).toBeGreaterThan(X_POST_LIMIT - 10);
    expect(cut.split("\n")).toEqual([
      "Purrhaps #5 · 300/300",
      "🟪🟪🟪🟪🟪🟪🐱🟪🟪🟪",
      "",
      expect.stringMatching(/^🟪 Lo[ Long]+…$/),
      expect.stringMatching(/^🟪 Lo[ Long]+…$/),
      expect.stringMatching(/^🟪 Lo[ Long]+…$/),
      "",
      "Purrfect day! Beat Mewtex by 100",
      URL,
    ]);
  });

  it("never shares a game's own card", () => {
    expect(day(["Purrlap", 88, "21/24 placements"])).not.toContain("never shared");
  });
});

describe("buildSpinShareText", () => {
  it("shares a random game in the day's style", () => {
    const text = buildSpinShareText({ siteName: "Purrhaps", title: "Time Warp", result: done(1, 85, "Score 85"), url: URL });
    expect(text).toBe(["Purrhaps random game", "🟩 Time Warp · Score 85", "", URL].join("\n"));
    expect(xWeightedLength(text)).toBe(xCount(text));
  });
});
