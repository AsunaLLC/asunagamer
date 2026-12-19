/**
 * Candidate Catwalk puzzles: `pnpm --filter @purrhaps/game-catwalk exec tsx scripts/generate.ts [count] [seed]`.
 *
 * Draws random walks the way the game allows them (flap on the left edge, bowl
 * on the right, 15-21 tiles, at least four turns), keeps those whose row and
 * column counts leave exactly one walk, and prints each with how many walks
 * the rows alone and the columns alone allow (higher is harder to reason out).
 * Paste a payload into a day or a level; content.ts checks it again.
 */
import { boardOf, cell, colOf, MAX_LENGTH, MIN_LENGTH, MIN_TURNS, type Puzzle, rowOf, SIZE, turns } from "../src/logic";
import { openness, pick, rng } from "../src/sim";
import { routesMatching } from "../src/solver";

const count = Number(process.argv[2] ?? 10);
const r = rng(Number(process.argv[3] ?? 1));
let made = 0;
for (let guard = 0; made < count && guard < 5000; guard++) {
  const start = cell(Math.floor(r() * SIZE), 0);
  const end = cell(Math.floor(r() * SIZE), SIZE - 1);
  const steps = Math.abs(rowOf(start) - rowOf(end)) + SIZE - 1;
  const lengths: number[] = [];
  for (let l = MIN_LENGTH; l <= MAX_LENGTH; l++) if ((l - 1 - steps) % 2 === 0) lengths.push(l);
  const length = pick(lengths, r);
  const options = routesMatching({ start, end, length }, 30_000).filter((x) => turns(x) >= MIN_TURNS);
  if (!options.length) continue;
  const route = pick(options, r);
  const puzzle: Puzzle = { route: route.map((c) => [rowOf(c), colOf(c)]) };
  const board = boardOf(puzzle);
  if (routesMatching(board, 2).length !== 1) continue;
  made++;
  const open = openness(board);
  console.log(JSON.stringify({ length, turns: turns(route), rowsOnly: open.rows, colsOnly: open.cols, puzzle }));
}
