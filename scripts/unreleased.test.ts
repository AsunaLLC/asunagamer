import { describe, expect, it } from "vitest";
import { leakMatcher, lineRedactor, type Unreleased } from "./unreleased";

// Made-up puzzles: real queued content never goes in this public repo.
const u: Unreleased = {
  cutoff: 8,
  last: 30,
  secrets: [
    { text: "the lighthouse keeper's cat", day: 12 },
    { text: "mewtex hides the moon", day: 10 },
  ],
  words: [
    { text: "lantern", puzzle: "#9/2", day: 9 },
    { text: "harbour", puzzle: "#9/2", day: 9 },
    { text: "anchor", puzzle: "#9/2", day: 9 },
    { text: "key", puzzle: "#11/1", day: 11 },
  ],
  gameNames: ["common-thread", "common thread", "fat-cat", "fat cat"],
};
const match = leakMatcher(u);
const redact = lineRedactor(u);

describe("log leak matcher", () => {
  it("finds a phrase from a day that isn't live, whole words, any case, through colour codes", () => {
    expect(match("expected 'The Lighthouse Keeper's Cat' to be")).toEqual({ day: 12, kind: "content" });
    expect(match("note: \u001b[32mmewtex hides the moon\u001b[39m")).toEqual({ day: 10, kind: "content" });
  });

  it("needs three words of one puzzle on a line before single words count", () => {
    expect(match("queued daily (lantern, harbour, anchor) at 4 tries")).toEqual({ day: 9, kind: "content" });
    expect(match("lantern and harbour")).toBeNull();
    expect(match("deploy-key: *** key key")).toBeNull();
    expect(match(`lantern ${"x".repeat(200)} harbour ${"y".repeat(200)} anchor`)).toBeNull();
  });

  it("finds a day that isn't live named next to a game", () => {
    expect(match("Published: #9 common-thread + fat-cat")).toEqual({ day: 9, kind: "games" });
    expect(match("Published: #8 common-thread + fat-cat")).toBeNull();
    expect(match("pull request #47 fixed fat-cat")).toBeNull();
  });

  it("ignores the prefix of `gh run view --log` lines and log timestamps", () => {
    expect(match("check\tRun lantern harbour\t2026-12-23T05:48:56.3598199Z anchor")).toBeNull();
  });
});

describe("log redactor", () => {
  it("hides the giveaway and keeps the rest of the line", () => {
    expect(redact("expected 'the lighthouse keeper's cat' to equal x")).toBe("expected '[unreleased]' to equal x");
    expect(redact("queued daily (lantern, harbour, anchor) at 4 tries")).toBe(
      "queued daily ([unreleased], [unreleased], [unreleased]) at 4 tries",
    );
    expect(redact("#9 common-thread + fat-cat")).toBe("#9 [unreleased] + [unreleased]");
  });

  it("passes other lines through untouched", () => {
    for (const line of ["✓ 170 tests passed", "#8 common-thread + fat-cat", "lantern"]) expect(redact(line)).toBe(line);
    expect(redact("\u001b[32m✓\u001b[39m ok")).toBe("\u001b[32m✓\u001b[39m ok");
  });
});
