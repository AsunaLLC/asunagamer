/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots (src/sim.ts) play the real rules on every scheduled walk and fresh
 * generated ones: random (ignores the clues), rows (only the row counts),
 * cols (only the column counts) and typical (overlooks clues). The game has no
 * limit on tries; a bot that isn't done in three gives up. Both halves of the
 * clues must matter, and guessing must get nowhere.
 */
import { describe, expect, it } from "vitest";
import { contentProblem } from "./content";
import { boardOf, cell, colOf, MAX_LENGTH, MIN_LENGTH, MIN_TURNS, type Puzzle, rowOf, SIZE, turns } from "./logic";
import { colsBot, pick, randomBot, rng, rowsBot, simulate as play, type Bot, typicalBot } from "./sim";
import { routesMatching } from "./solver";

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles).filter((p) => p.game === "catwalk").map((p) => p.puzzle as Puzzle);

const RUNS = 40;

/** The scheduled walks plus generated ones whose counts leave one walk, as scripts/generate.ts makes them. */
function puzzles(count: number): Puzzle[] {
  const r = rng(1);
  const out: Puzzle[] = [...scheduled];
  while (out.length < count) {
    const start = cell(Math.floor(r() * SIZE), 0);
    const end = cell(Math.floor(r() * SIZE), SIZE - 1);
    const steps = Math.abs(rowOf(start) - rowOf(end)) + SIZE - 1;
    const lengths = [];
    for (let l = MIN_LENGTH; l <= MAX_LENGTH; l++) if ((l - 1 - steps) % 2 === 0) lengths.push(l);
    const options = routesMatching({ start, end, length: pick(lengths, r) }, 30_000).filter((x) => turns(x) >= MIN_TURNS);
    if (!options.length) continue;
    const p: Puzzle = { route: pick(options, r).map((c) => [rowOf(c), colOf(c)]) };
    if (contentProblem(p) === null) out.push(p);
  }
  return out;
}

const all = puzzles(RUNS);
const simulate = (bot: Bot, seed: number) => play(all, bot, seed);

describe("difficulty", { timeout: 120_000 }, () => {
  const random = simulate(randomBot, 11);
  const rows = simulate(rowsBot, 12);
  const cols = simulate(colsBot, 13);
  const typical = simulate(typicalBot, 14);
  console.table({ random, rows, cols, typical });

  it("every scheduled walk is unique from its clues", () => {
    for (const p of scheduled) expect(routesMatching(boardOf(p), 2)).toHaveLength(1);
  });
  it("random play never finds the walk", () => expect(random.winRate).toBeLessThanOrEqual(0.02));
  it("both halves of the clues matter", () => {
    // Averaged over fresh walks, some of which lean on one half: scripts/generate.ts reports each, and
    // levels.test.ts holds every level to 50%.
    expect(rows.winRate).toBeLessThanOrEqual(0.6);
    expect(cols.winRate).toBeLessThanOrEqual(0.6);
  });
  it("a player who reads the clues wins, and a careless one needs a second try", () => {
    expect(typical.winRate).toBeGreaterThanOrEqual(0.9);
    expect(typical.perfectRate).toBeLessThan(0.8);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, rows, cols, typical].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
