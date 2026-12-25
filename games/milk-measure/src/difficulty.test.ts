/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots (src/sim.ts) play the real rules on the three levels plus generated
 * puzzles that pass the same content gates as a daily: random, skipper (never
 * pours bowl to bowl), naive (the textbook two-bowl loop), greedy (pour toward
 * the number), typical (plans most moves) and strong (the solver).
 *
 * The game has no limit on moves; a bot that isn't done in three times par
 * (`Board.limit`) gives up.
 */
import { seeded } from "@purrhaps/play/testing";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/milk-measure.json";
import { qualityProblems } from "./content";
import { boardOf, type Board, isValidPuzzle, MAX_SIZE, MIN_SIZE, movesUsed, type Puzzle } from "./logic";
import { type Bot, greedyBot, naiveBot, playOut, randomBot, skipperBot, strongBot, typicalBot } from "./sim";

const RUNS = 4;
const GENERATED = 57;

/** Puzzles as Mewtex would write them: random bowls and target, kept only if they pass every gate. */
function puzzles(): Board[] {
  const r = seeded(1);
  const out: Puzzle[] = library.levels.map((l) => l.puzzle as Puzzle);
  const size = () => MIN_SIZE + 1 + Math.floor(r() * (MAX_SIZE - MIN_SIZE));
  while (out.length < library.levels.length + GENERATED) {
    const bowls = [size(), size(), size()];
    const p = { bowls, target: 1 + Math.floor(r() * (Math.max(...bowls) - 1)) };
    if (isValidPuzzle(p) && qualityProblems(p).length === 0) out.push(p);
  }
  return out.map(boardOf);
}

type Tier = "missed" | "cleared" | "good" | "great" | "purrfect";

function summarize(boards: Board[], bot: Bot, seed: number) {
  const tiers: Record<Tier, number> = { missed: 0, cleared: 0, good: 0, great: 0, purrfect: 0 };
  let over = 0;
  let n = 0;
  boards.forEach((board, i) => {
    for (let k = 0; k < RUNS; k++) {
      const { state, result } = playOut(board, bot, seeded(seed * 10_000 + i * 10 + k));
      const s = result.score ?? 0;
      const tier: Tier =
        result.outcome === "lost" ? "missed" : result.perfect ? "purrfect" : s >= 80 ? "great" : s >= 60 ? "good" : "cleared";
      tiers[tier]++;
      if (result.outcome === "won") over += movesUsed(state) - board.par;
      n++;
    }
  });
  const share = (k: Tier) => tiers[k] / n;
  const wins = n - tiers.missed;
  return {
    winRate: wins / n,
    goodOrBetter: share("good") + share("great") + share("purrfect"),
    purrfect: share("purrfect"),
    meanOverPar: wins ? over / wins : 0,
    tiers,
  };
}

describe("difficulty", { timeout: 120_000 }, () => {
  const boards = puzzles();
  const random = summarize(boards, randomBot, 1);
  const skipper = summarize(boards, skipperBot, 2);
  const naive = summarize(boards, naiveBot, 3);
  const greedy = summarize(boards, greedyBot, 4);
  const typical = summarize(boards, typicalBot(5), 5);
  const strong = summarize(boards, strongBot, 6);
  console.table(
    Object.fromEntries(
      Object.entries({ random, skipper, naive, greedy, typical, strong }).map(([k, v]) => [
        k,
        { win: v.winRate.toFixed(2), goodPlus: v.goodOrBetter.toFixed(2), purrfectShare: v.purrfect.toFixed(2), overPar: v.meanOverPar.toFixed(1), ...v.tiers },
      ]),
    ),
  );

  it("random pouring rarely measures it within three times the fewest moves", () => expect(random.winRate).toBeLessThanOrEqual(0.1));
  it("never pouring bowl to bowl never wins (the pour is the whole puzzle)", () => expect(skipper.winRate).toBe(0));
  it("the textbook two-bowl loop rarely reaches Good", () => expect(naive.goodOrBetter).toBeLessThanOrEqual(0.4));
  it("pouring toward the number rarely reaches Good", () => expect(greedy.goodOrBetter).toBeLessThanOrEqual(0.4));
  it("simple habits are rarely Purrfect", () => {
    for (const bot of [random, naive, greedy]) expect(bot.purrfect).toBeLessThanOrEqual(0.1);
  });
  it("a typical player usually clears it, often well, rarely perfectly", () => {
    expect(1 - typical.winRate).toBeLessThanOrEqual(0.1);
    expect(typical.goodOrBetter).toBeGreaterThanOrEqual(0.4);
    expect(typical.goodOrBetter).toBeLessThanOrEqual(0.95);
    expect(typical.purrfect).toBeLessThan(0.4);
  });
  it("the solver always makes par", () => expect(strong.purrfect).toBe(1));
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, greedy, typical, strong].flatMap((s) => Object.entries(s.tiers).filter(([, n]) => n > 0).map(([t]) => t)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
