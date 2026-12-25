/**
 * Bots that play Purrhop's real rules, for the difficulty simulation, the
 * ladder test and the content quality gate. DOM-free.
 *
 * The game has no limit on jumps; a bot that isn't on the fish within its
 * patience (`board.cap`: par + SLACK, unless told otherwise) gives up.
 */
import { seeded } from "@purrhaps/play/shuffle";
import { type Board, distancesTo, giveUp, landings, resultOf, shortestRouteCount, type State, UNDO } from "./logic";

export type Rand = () => number;
/** Pick the next move: a landing cell, or UNDO. */
export type Bot = (board: Board, route: readonly number[], rand: Rand) => number;

export const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;

const manhattan = (board: Board, a: number, b: number) =>
  Math.abs(Math.floor(a / board.size) - Math.floor(b / board.size)) + Math.abs((a % board.size) - (b % board.size));

const options = (board: Board, at: number) => landings(board.numbers, board.size, at);

/** Knows nothing: any legal jump, and Undo out of a dead end. */
export const randomBot: Bot = (board, route, r) => {
  const opts = options(board, route.at(-1)!);
  return opts.length ? pick(opts, r) : UNDO;
};

/** Naive: always hops to the landing nearest the fish (a guess now and then), never plans. */
export const greedyBot: Bot = (board, route, r) => {
  const opts = options(board, route.at(-1)!);
  if (!opts.length) return UNDO;
  if (r() < 0.1) return pick(opts, r);
  const best = Math.min(...opts.map((o) => manhattan(board, o, board.fish)));
  return pick(
    opts.filter((o) => manhattan(board, o, board.fish) === best),
    r,
  );
};

/**
 * A human-like planner: knows the tiles within `back` jumps of the fish (working
 * backwards), searches `ahead` jumps forward from the cat for one of them and
 * takes the shortest join it sees. Seeing none, it explores: a tile it hasn't
 * stood on, that isn't a dead end, nearest the fish, unless the tile it just
 * left had a clear way, in which case it undoes. Slips (a random jump) with
 * chance `noise`.
 */
export function planner(ahead: number, back: number, noise: number): Bot {
  return (board, route, r) => {
    const at = route.at(-1)!;
    const opts = options(board, at);
    if (!opts.length) return UNDO;
    if (r() < noise) return pick(opts, r);
    const dist = distancesTo(board.numbers, board.size, board.fish);
    const known = (c: number) => (dist[c]! >= 0 && dist[c]! <= back ? dist[c]! : Number.POSITIVE_INFINITY);
    // Fewest jumps to the fish this player can see through each first jump.
    const seen = (first: number): number => {
      let best = known(first);
      let frontier = [first];
      for (let d = 1; d < ahead && frontier.length; d++) {
        frontier = [...new Set(frontier.flatMap((c) => options(board, c)))];
        for (const c of frontier) best = Math.min(best, d + known(c));
      }
      return best;
    };
    const scored = opts.map((o) => ({ o, s: seen(o) }));
    const best = Math.min(...scored.map((x) => x.s));
    if (Number.isFinite(best)) return pick(scored.filter((x) => x.s === best).map((x) => x.o), r);
    // Lost after a jump from a tile where the way was clear: back up one (the jump still counts).
    const prev = route.at(-2);
    if (prev !== undefined && options(board, prev).some((o) => Number.isFinite(seen(o)))) return UNDO;
    const stood = new Set(route);
    const h = (o: number) => (stood.has(o) ? 20 : 0) + (options(board, o).length === 0 ? 40 : 0) + manhattan(board, o, board.fish);
    const bestH = Math.min(...opts.map(h));
    return pick(opts.filter((o) => h(o) === bestH), r);
  };
}

/** Hasty: sees two jumps ahead and which tiles jump onto the fish; slips now and then. */
export const hastyBot: Bot = planner(2, 1, 0.1);
/** Typical: an unhurried player, three jumps ahead and two back from the fish, with the odd slip (undone once it notices). */
export const typicalBot: Bot = planner(3, 2, 0.07);
/** Forward only: plans three jumps ahead but never works backwards from the fish. */
export const forwardBot: Bot = planner(3, 0, 0);
/** Careful: three ahead, two back from the fish, no slips. */
export const carefulBot: Bot = planner(3, 2, 0);

/** Strong: the whole board worked backwards from the fish, so every jump is on a shortest route. */
export const strongBot: Bot = (board, route, r) => {
  const dist = distancesTo(board.numbers, board.size, board.fish);
  const at = route.at(-1)!;
  return pick(
    options(board, at).filter((o) => dist[o] === dist[at]! - 1),
    r,
  );
};

/** Play one game with a bot that gives up after `patience` jumps; returns the final state. */
export function playOut(board: Board, bot: Bot, r: Rand, patience = board.cap): State {
  const moves: number[] = [];
  const route = [board.start];
  for (let used = 0; route.at(-1) !== board.fish && used < patience; ) {
    const m = bot(board, route, r);
    if (m === UNDO && route.length <= 1) break;
    moves.push(m);
    if (m === UNDO) route.pop();
    else {
      route.push(m);
      used++;
    }
  }
  return giveUp({ moves }, board);
}

export interface Stats {
  winRate: number;
  parRate: number;
  meanScore: number;
  tiers: Record<string, number>;
}

const tierOf = (score: number, won: boolean) =>
  !won ? "missed" : score >= 100 ? "purrfect" : score >= 80 ? "great" : score >= 60 ? "good" : "cleared";

export function simulate(boards: readonly Board[], bot: Bot, seed: number, runsEach = 1): Stats {
  const r = seeded(seed);
  let wins = 0;
  let pars = 0;
  let total = 0;
  let n = 0;
  const tiers: Record<string, number> = {};
  for (const board of boards) {
    for (let i = 0; i < runsEach; i++) {
      const result = resultOf(playOut(board, bot, r), board);
      n++;
      const won = result?.outcome === "won";
      const score = result?.score ?? 0;
      if (won) wins++;
      if (score === 100) pars++;
      total += score;
      const t = tierOf(score, won);
      tiers[t] = (tiers[t] ?? 0) + 1;
    }
  }
  return { winRate: wins / n, parRate: pars / n, meanScore: Math.round(total / n), tiers };
}

export interface Quality {
  randomWin: number;
  greedyPar: number;
  shortestRoutes: number;
  fishEntrances: number;
  /** A careful planner (three jumps ahead, two back from the fish) reaches the fish within `cap` this often: the board is fair. */
  carefulWin: number;
  /** ...and makes par this often: par takes more than careful local planning. */
  carefulPar: number;
}

/** The numbers the content quality gate checks. Deterministic. */
export function qualityOf(board: Board): Quality {
  const random = simulate([board], randomBot, 7, 400);
  const greedy = simulate([board], greedyBot, 8, 200);
  let fishEntrances = 0;
  for (let c = 0; c < board.cells; c++) if (options(board, c).includes(board.fish)) fishEntrances++;
  const careful = simulate([board], carefulBot, 9, 60);
  return {
    randomWin: random.winRate,
    greedyPar: greedy.parRate,
    shortestRoutes: shortestRouteCount(board),
    fishEntrances,
    carefulWin: careful.winRate,
    carefulPar: careful.parRate,
  };
}
