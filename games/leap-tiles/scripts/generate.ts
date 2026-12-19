/**
 * Board generator for Purrhop: Mewtex's stand-in for writing new days and levels.
 *
 *   pnpm exec tsx games/leap-tiles/scripts/generate.ts <size> <count> [seed] [par]
 *
 * Fills a grid at random, then hill-climbs single tiles toward a long par, few
 * shortest routes, one or two ways onto the fish and a low random-bot win rate.
 * Prints payloads that pass parsePuzzle and qualityProblems.
 */
import { seeded } from "@purrhaps/play/shuffle";
import { parsePuzzle, qualityProblems } from "../src/content";
import { boardOf, distancesTo, landings, MAX_PAR, type Puzzle } from "../src/logic";
import { qualityOf } from "../src/sim";

const size = Number(process.argv[2] ?? 6);
const count = Number(process.argv[3] ?? 3);
const seed = Number(process.argv[4] ?? 1);
const targetPar = Number(process.argv[5] ?? 8);
const r = seeded(seed);
const cells = size * size;

function toPuzzle(numbers: number[], start: number, fish: number): Puzzle {
  const grid = Array.from({ length: size }, (_, row) => numbers.slice(row * size, row * size + size));
  return { grid, start: [Math.floor(start / size), start % size], fish: [Math.floor(fish / size), fish % size] };
}

/** A start as close to the target par as the board allows (ties broken at random), and its par. */
function farthest(numbers: number[], fish: number): { start: number; par: number } {
  const dist = distancesTo(numbers, size, fish);
  const far = Math.min(targetPar, MAX_PAR, Math.max(...dist));
  const starts = dist.flatMap((d, c) => (d === far ? [c] : []));
  return { start: starts[Math.floor(r() * starts.length)] ?? -1, par: far };
}

function fitness(numbers: number[], fish: number): { f: number; puzzle: Puzzle | null } {
  const { start, par } = farthest(numbers, fish);
  if (start < 0 || par < 3) return { f: -1000, puzzle: null };
  const puzzle = toPuzzle(numbers, start, fish);
  let entrances = 0;
  for (let c = 0; c < cells; c++) if (landings(numbers, size, c).includes(fish)) entrances++;
  const cheap = { randomWin: 0, greedyPar: 0, shortestRoutes: 1, carefulWin: 0, carefulPar: 0 };
  const q = par >= targetPar - 1 ? qualityOf(boardOf(puzzle)) : cheap;
  const f = par * 10 - Math.max(0, entrances - 2) * 15 - q.randomWin * 200 - q.greedyPar * 100 - Math.max(0, q.shortestRoutes - 2) * 4 + Math.min(q.carefulWin, 0.85) * 150 - Math.max(0, q.carefulPar - 0.5) * 60;
  return { f, puzzle };
}

const out: Puzzle[] = [];
for (let attempt = 0; out.length < count && attempt < 200; attempt++) {
  const numbers = Array.from({ length: cells }, () => 1 + Math.floor(r() * (size - 1)));
  const fish = Math.floor(r() * cells);
  numbers[fish] = 0;
  let cur = fitness(numbers, fish);
  for (let step = 0; step < 1500; step++) {
    const c = Math.floor(r() * cells);
    if (c === fish) continue;
    const old = numbers[c]!;
    numbers[c] = 1 + Math.floor(r() * (size - 1));
    const next = fitness(numbers, fish);
    if (next.f >= cur.f) cur = next;
    else numbers[c] = old;
  }
  const p = cur.puzzle;
  if (!p) continue;
  try {
    parsePuzzle(p);
  } catch {
    continue;
  }
  const board = boardOf(p);
  if (board.par !== targetPar || qualityProblems(p).length) continue;
  out.push(p);
  console.error(`#${out.length} par ${board.par}`, qualityOf(board));
  console.log(JSON.stringify(p));
}
