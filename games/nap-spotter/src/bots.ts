/**
 * Bots for the difficulty simulation (difficulty.test.ts) and for checking
 * new rooms. DOM-free. Every bot except random and the guesser tracks every
 * hiding that fits perfectly, which no person can, so they overstate players.
 */
import { type Rand, rng } from "./rng";
import { apply, type Board, boardOf, CATS, CHECKS, checks, type Move, type Puzzle, remaining, resultOf, type State, statusOf, triesFor, triesUsed } from "./logic";
import { triesNeeded } from "./sight";

export const MAX_TRIES = 9; // keep in step with package.json purrhaps.maxTries

const pick = <T,>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;
export type Bot = (board: Board, state: State, r: Rand) => Move;

const left = (board: Board, state: State) => triesFor(board, MAX_TRIES) - triesUsed(state);
const lookedFrom = (state: State) => new Set(state.moves.flatMap((m) => ("look" in m ? [m.look] : [])));
const freeTiles = (board: Board, state: State) => board.floor.filter((t) => !lookedFrom(state).has(t));
const answerRow = (board: Board, at: number) => board.answers[board.floor.indexOf(at)]!;

/** Splits the hidings still possible? */
const informative = (board: Board, set: readonly number[], at: number) => new Set(set.map((h) => answerRow(board, at)[h])).size > 1;

/** Check when sure, or when only checks can still win. */
function checkNow(board: Board, state: State, r: Rand): Move | null {
  const set = remaining(board, state);
  const checksLeft = CHECKS - checks(state).length;
  if (set.length === 1 || left(board, state) <= checksLeft || left(board, state) <= 1) return { check: board.hidings[pick(set, r)]! };
  return null;
}

/** Random: looks from random tiles and checks random cushions, ignoring every answer. */
const randomBot: Bot = (board, state, r) => {
  const tried = checks(state).map((c) => c.check.join());
  if (left(board, state) <= CHECKS - checks(state).length) return { check: pick(board.hidings.filter((h) => !tried.includes(h.join())), r) };
  return { look: pick(freeTiles(board, state), r) };
};

/** Unplanned: looks from random tiles, but remembers every answer and checks a hiding that fits. */
const unplanned: Bot = (board, state, r) => {
  if (left(board, state) <= 1) return { check: board.hidings[pick(remaining(board, state), r)]! };
  return { look: pick(freeTiles(board, state), r) };
};

const guesser: Bot = (board, state, r) => ({ check: board.hidings[pick(remaining(board, state), r)]! });

const naive: Bot = (board, state, r) => {
  const now = checkNow(board, state, r);
  if (now) return now;
  const seesCushions = (t: number) => board.cushions.filter((c) => board.sight[t]![c]).length;
  const order = [...board.floor].sort((a, b) => seesCushions(b) - seesCushions(a) || a - b);
  return { look: order.find((t) => !lookedFrom(state).has(t))! };
};

const halves: Bot = (board, state, r) => {
  const now = checkNow(board, state, r);
  if (now) return now;
  const set = remaining(board, state);
  const live = [...new Set(set.flatMap((h) => board.hidings[h]!))];
  const options = freeTiles(board, state).filter((t) => informative(board, set, t));
  const off = (t: number) => Math.abs(live.filter((c) => board.sight[t]![c]).length - live.length / 2);
  const best = Math.min(...options.map(off));
  return { look: pick(options.filter((t) => off(t) === best), r) };
};

const careful: Bot = (board, state, r) => {
  const now = checkNow(board, state, r);
  if (now) return now;
  const set = remaining(board, state);
  return { look: pick(freeTiles(board, state).filter((t) => informative(board, set, t)), r) };
};

/**
 * Strong: plays for the best score. It only takes looks that still guarantee a
 * win within the tries left (exact minimax), and among those the one most
 * likely to leave a try to spare (Purrfect), then the fewest tries expected.
 */
const strong: Bot = (board, state, r) => {
  const set = remaining(board, state);
  const checksLeft = CHECKS - checks(state).length;
  const tries = left(board, state);
  if (set.length === 1) return { check: board.hidings[set[0]!]! };
  let best: { move: Move; early: number; expected: number } | null = null;
  for (const t of freeTiles(board, state)) {
    if (!informative(board, set, t)) continue;
    const groups = new Map<number, number[]>();
    for (const h of set) groups.set(answerRow(board, t)[h]!, [...(groups.get(answerRow(board, t)[h]!) ?? []), h]);
    const needs = [...groups.values()].map((g) => [g.length, triesNeeded(board.answers, g, CATS, checksLeft, 8)] as const);
    if (1 + Math.max(...needs.map(([, n]) => n)) > tries) continue;
    const early = needs.reduce((s, [size, n]) => s + (1 + n <= tries - 1 ? size : 0), 0);
    const expected = needs.reduce((s, [size, n]) => s + size * n, 0);
    if (!best || early > best.early || (early === best.early && expected < best.expected)) best = { move: { look: t }, early, expected };
  }
  return best ? best.move : { check: board.hidings[pick(set, r)]! };
};

export function play(p: Puzzle, bot: Bot, seed: number) {
  const board = boardOf(p);
  const r = rng(seed);
  let state: State = { moves: [] };
  for (let guard = 0; guard < 40 && statusOf(state, board, MAX_TRIES) === "playing"; guard++) {
    const next = apply(state, board, MAX_TRIES, bot(board, state, r));
    if (next === state) throw new Error("bot made a refused move");
    state = next;
  }
  return resultOf(state, board, MAX_TRIES)!;
}




/** How many of `runs` seeded games this bot finishes within par (Purrfect) on the room. */
export function withinPar(p: Puzzle, bot: Bot, runs: number, seed = 1): number {
  let n = 0;
  for (let s = 0; s < runs; s++) if (play(p, bot, seed + s).perfect) n++;
  return n;
}

/** Hidings a person keeps track of: every 0 and 2 look, but of the 1 looks only the latest `keep`. */
export function humanRemaining(board: Board, state: State, keep: number): number[] {
  const all = state.moves.flatMap((m) => ("look" in m ? [{ at: m.look, n: board.cats.filter((c) => board.sight[m.look]![c]).length }] : []));
  const ones = all.filter((l) => l.n === 1).slice(-keep);
  const used = all.filter((l) => l.n !== 1).concat(ones);
  const wrong = checks(state).map((c) => c.check.join());
  return board.hidings.flatMap((h, i) => (used.every((l) => answerRow(board, l.at)[i] === l.n) && !wrong.includes(h.join()) ? [i] : []));
}
const human = (keep: number): Bot => (board, state, r) => {
  const set = humanRemaining(board, state, keep);
  const checksLeft = CHECKS - checks(state).length;
  if (set.length === 1 || left(board, state) <= checksLeft || left(board, state) <= 1) return { check: board.hidings[pick(set, r)]! };
  const opts = freeTiles(board, state).filter((t) => informative(board, set, t));
  return opts.length ? { look: pick(opts, r) } : { check: board.hidings[pick(set, r)]! };
};

export const BOTS: Record<string, Bot> = { random: randomBot, guesser, unplanned, naive, halves, typical: human(2), careful, strong };
