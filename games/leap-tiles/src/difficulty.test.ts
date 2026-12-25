/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots (src/sim.ts) play the real rules on the levels, any scheduled days and
 * 60 boards from scripts/generate.ts (src/sample-boards.json, a test fixture:
 * the bundle never imports it). Numbers go in the ledger notes.
 *
 * - random: any legal jump (Undo out of dead ends): the chance line
 * - naive: always hops to the landing nearest the fish
 * - hasty: two jumps ahead, knows which tiles jump onto the fish, slips 10%
 * - forward (mechanic-skipper): plans three jumps ahead but never works back from the fish
 * - typical: an unhurried player, three jumps ahead and two back from the fish, slips 7% (undoes when lost)
 * - strong: works the whole board back from the fish
 *
 * The game has no limit on jumps; a bot not on the fish within `cap` (par + SLACK) gives up.
 */
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/leap-tiles.json";
import { boardOf, type Puzzle } from "./logic";
import samples from "./sample-boards.json";
import { forwardBot, greedyBot, hastyBot, randomBot, simulate, strongBot, typicalBot } from "./sim";

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const scheduled = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "leap-tiles")
  .map((p) => p.puzzle as Puzzle);

const boards = [...library.levels.map((l) => l.puzzle as Puzzle), ...scheduled, ...(samples as Puzzle[])].map(boardOf);
const RUNS = 8;

describe("difficulty", { timeout: 300_000 }, () => {
  const random = simulate(boards, randomBot, 11, RUNS);
  const naive = simulate(boards, greedyBot, 12, RUNS);
  const hasty = simulate(boards, hastyBot, 13, RUNS);
  const forward = simulate(boards, forwardBot, 14, RUNS);
  const typical = simulate(boards, typicalBot, 15, RUNS);
  const strong = simulate(boards, strongBot, 16, RUNS);
  console.log(`${boards.length} boards x ${RUNS} runs`);
  console.table({ random, naive, hasty, forward, typical, strong });

  const goodPlus = (s: typeof random) => ((s.tiers.good ?? 0) + (s.tiers.great ?? 0) + (s.tiers.purrfect ?? 0)) / (boards.length * RUNS);
  const missed = (s: typeof random) => (s.tiers.missed ?? 0) / (boards.length * RUNS);

  it("random play rarely reaches the fish within par + SLACK jumps", () => expect(missed(random)).toBeGreaterThanOrEqual(0.9));
  it("hopping toward the fish rarely reaches Good", () => expect(goodPlus(naive)).toBeLessThanOrEqual(0.4));
  it("working back from the fish is necessary: forward-only planning does much worse", () => {
    expect(strong.winRate - forward.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("a typical player usually gets there within par + SLACK jumps, and is Purrfect under 40%", () => {
    expect(missed(typical)).toBeLessThanOrEqual(0.1);
    expect(typical.parRate).toBeLessThan(0.4);
  });
  it("a strong player always makes par", () => expect(strong.parRate).toBe(1));
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([naive, hasty, forward, typical, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
