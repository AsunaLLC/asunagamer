/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots (src/sim.ts) play the real rules on floors made the way Mewtex makes
 * them (generate(), kept only if they pass the content quality gate), plus any
 * scheduled payloads: random, straight (never steps away from the fridge, so
 * it skips the core idea), greedy, typical, careful and strong.
 */
import { describe, expect, it } from "vitest";
import { parsePuzzle, qualityProblems } from "./content";
import type { Puzzle } from "./logic";
import { type Bot, carefulBot, generate, greedyBot, randomBot, rng, simulate, straightBot, strongBot, typicalBot } from "./sim";

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "quiet-paws")
  .map((p) => parsePuzzle(p.puzzle));

const FLOORS = 36;

/** Scheduled floors plus generated ones that pass the quality gate. */
function floors(): Puzzle[] {
  const r = rng(1);
  const out: Puzzle[] = [...scheduled];
  while (out.length < FLOORS) {
    const p = generate(r, 6 + (out.length % 2), 500);
    if (qualityProblems(p).length === 0) out.push(p);
  }
  return out;
}

describe("difficulty", { timeout: 300_000 }, () => {
  const puzzles = floors();
  const runs = puzzles.flatMap((p) => Array<Puzzle>(5).fill(p));
  const sim = (bot: Bot, seed: number) => simulate(runs, bot, seed);
  const random = sim(randomBot, 11);
  const straight = sim(straightBot, 12);
  const greedy = sim(greedyBot, 13);
  const typical = sim(typicalBot, 14);
  const careful = sim(carefulBot, 15);
  const strong = sim(strongBot, 16);
  const table = { random, straight, greedy, typical, careful, strong };
  console.table(Object.fromEntries(Object.entries(table).map(([k, s]) => [k, { ...s, tiers: JSON.stringify(s.tiers) }])));

  it("random routes are Knocked off at least 90% of the time", () => expect(random.winRate).toBeLessThanOrEqual(0.1));
  it("always stepping onto the quietest next board fails", () => expect(greedy.meanScore).toBeLessThanOrEqual(40));
  it("detours matter: a player who only heads for the fridge does much worse", () => {
    expect(typical.meanScore - straight.meanScore).toBeGreaterThanOrEqual(25);
  });
  it("a typical player clears it, but the quietest route takes real search", () => {
    expect(typical.winRate).toBeGreaterThanOrEqual(0.9);
    expect(typical.purrfectRate).toBeLessThanOrEqual(0.7);
    expect(careful.purrfectRate).toBeGreaterThan(typical.purrfectRate);
  });
  it("is fair: the quietest route always exists and is Purrfect", () => expect(strong.purrfectRate).toBe(1));
  it("results spread across at least four Score tiers", () => {
    const seen = new Set(Object.values(table).flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
});
