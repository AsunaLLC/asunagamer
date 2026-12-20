/**
 * Writes candidate Purrcel puzzles that pass the quality gate, with bot numbers.
 * Usage: pnpm tsx games/snug-fit/scripts/generate.ts <count> <seed> [rows cols bites]
 */
import { qualityProblems } from "../src/content";
import { allShapes, randomBed, randomTiling, toPuzzle } from "../src/generate";
import { boardOf, MAX_PIECES, MIN_PIECES } from "../src/logic";
import { naiveBot, randomBot, rng, simulate, skipperBot, typicalBot } from "../src/sim";

const [count = "5", seed = "1", rowsArg, colsArg, bitesArg] = process.argv.slice(2);
const r = rng(Number(seed));
const shapes = allShapes();
let found = 0;
for (let attempt = 0; attempt < 20000 && found < Number(count); attempt++) {
  const rows = Number(rowsArg ?? 5 + Math.floor(r() * 3));
  const cols = Number(colsArg ?? 5 + Math.floor(r() * 3));
  const bed = randomBed(r, rows, cols, Number(bitesArg ?? 2 + Math.floor(r() * 4)));
  if (!bed) continue;
  const tiling = randomTiling(r, bed, shapes);
  if (!tiling || tiling.length < MIN_PIECES || tiling.length > MAX_PIECES) continue;
  const puzzle = toPuzzle(r, bed, tiling);
  if (qualityProblems(puzzle).length) continue;
  const runs = Array(100).fill(puzzle);
  const t = simulate(runs, typicalBot, 5);
  const s = simulate(runs, skipperBot, 6);
  const n = simulate(runs, naiveBot, 7);
  const rb = simulate(runs.slice(0, 40), randomBot, 8);
  found++;
  console.log(JSON.stringify({ puzzle, pieces: tiling.length, area: bed.length, typical: [t.winRate, t.perfectRate, t.medianMoves], skipper: s.winRate, naive: n.winRate, random: rb.winRate, par: boardOf(puzzle).par }));
}
