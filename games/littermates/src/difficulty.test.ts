/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots from sim.ts play the real rules on today's payload and on generated
 * puzzles of the same shape, and the test asserts the depth targets. Keep it
 * committed so a rules change can't silently make the game trivial or
 * impossible.
 *
 * Every round has its own three tries and scores 3, 2, 1 or 0 points; the
 * score is the average of the rounds and a win is 60 or more. A miss says only
 * "not the pair", so the core mechanic is knowing how species are related:
 * the mechanic-skipper is a bot with no biology at all. Points games may let a
 * random player clear the pass bar up to 10% of the time
 * (references/depth-and-difficulty.md).
 */
import { dayFileName, FIRST_PUZZLES } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { kinOf, markOf, type Pick, type Puzzle, type Round, toPick, TRIES_PER_ROUND } from "./logic";
import { type Case, rng, simulateAll, table } from "./sim";

const GENERATED = 60;
const RUNS_PER_PUZZLE = 20;

/** The game's launch puzzle (FIRST_PUZZLES), still queued or retired: the one these tests were written against. */
const LAUNCH = Object.entries(
  import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/{daily,retired}/*.json", { eager: true, import: "default" }),
).find(([file]) => file.endsWith(`/${dayFileName(FIRST_PUZZLES["littermates"]!)}`))?.[1].puzzles.find((p) => p.game === "littermates")?.puzzle;
const TODAY = LAUNCH!;

/**
 * The tempting wrong pair in each of today's rounds: one littermate and the
 * lookalike. Gorilla + chimp, hyena + wolf, hippo + pig, red panda + giant
 * panda, falcon + eagle, flamingo + spoonbill.
 */
const TODAY_LURES: Pick[] = [[0, 3], [0, 1], [0, 1], [0, 1], [0, 3], [0, 2]];

/** Today's payload plus puzzles with the same labels and shuffled trees. */
function cases(): Case[] {
  const r = rng(1);
  const out: Case[] = [{ puzzle: TODAY, lures: TODAY_LURES }];
  while (out.length < GENERATED + 1) {
    const rounds: Round[] = TODAY.rounds.map((base, i) => {
      const tree = [0, 1, 2, 3];
      for (let k = 3; k > 0; k--) {
        const j = Math.floor(r() * (k + 1));
        [tree[k], tree[j]] = [tree[j]!, tree[k]!];
      }
      return { ...base, species: base.species.map((s) => ({ ...s, name: `${s.name} ${out.length}.${i}` })), tree };
    });
    // The lure pairs a littermate with the "next" species, the classic lookalike.
    const lures = rounds.map((rd) => toPick(rd.tree[r() < 0.5 ? 0 : 1]!, rd.tree[2]!));
    out.push({ puzzle: { ...TODAY, rounds }, lures });
  }
  return out;
}

describe("difficulty", () => {
  const sims = simulateAll(cases(), RUNS_PER_PUZZLE);
  console.table(table(sims));
  const { random, naive, hunches, typical, strong } = sims;

  it("models today's lures as one littermate plus the lookalike, which gets a plain miss", () => {
    TODAY.rounds.forEach((round, i) => {
      expect(TODAY_LURES[i]!.filter((n) => kinOf(round).includes(n))).toHaveLength(1);
      expect(markOf(round, TODAY_LURES[i]!)).toBe("miss");
    });
  });
  it("random play rarely wins", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.1);
    expect(random.medianScore).toBeLessThan(40);
  });
  it("the naive heuristic often fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
    expect(naive.medianScore).toBeLessThan(60);
  });
  it("the core mechanic is necessary: no biology is clearly worse", () => {
    expect(strong.winRate - random.winRate).toBeGreaterThanOrEqual(0.25);
    expect(typical.winRate - naive.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("half-knowing a pair still pays", () => {
    expect(hunches.winRate - naive.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("a strong player is always Purrfect, with tries to spare in every round", () => {
    expect(strong.winRate).toBe(1);
    expect(strong.tiers.purrfect).toBe(Object.values(strong.tiers).reduce((a, b) => a + b, 0));
    // One guess per round: two of the three tries left over.
    expect(TRIES_PER_ROUND - strong.medianTries / TODAY.rounds.length).toBeGreaterThanOrEqual(2);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set(Object.values(sims).flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
    expect(Object.keys(typical.tiers).length).toBeGreaterThanOrEqual(3);
  });
});
