/**
 * Pure rules for Ripplehop. No DOM here, so it is easy to test.
 *
 * A pond of lily pads sits between two banks. Every pad bobs on its own beat
 * cycle: a pad with period 3 and up beats [0, 1] is above water on beats 0, 1,
 * 3, 4, 6, 7… and under water on beats 2, 5, 8…. The cat starts on the near
 * bank (below the pond) on beat 0 and makes one move per beat: hop to the pad
 * above, below, left or right, or wait where it is. It must always stand on a
 * pad that is up (or on a bank), pick up every fish, and hop off the top row
 * onto the far bank within the beat budget (par + SPARE_BEATS).
 *
 * The player plays it live: each move is final, the board shows the pond on
 * the next beat, and a move onto a pad that will be under water is refused. A
 * run ends the moment the far bank can no longer be reached in time (a trap,
 * or too many beats spent); each lost run costs one of three tries. The first
 * run to reach the far bank scores by its beats against par.
 *
 * Design notes (from the difficulty simulation, see difficulty.test.ts):
 * - The live one-beat preview keeps it fair (no splash from a misread pip);
 *   the depth is in planning several beats ahead and in the fish order.
 * - The run ends as soon as the bank is out of reach, so a doomed run never
 *   has to be played out beat by beat.
 */
import type { CompleteResult } from "@purrhaps/sdk";
import { grade, solveScore } from "@purrhaps/play/grade";
import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export const MIN_SIZE = 4;
export const MAX_W = 6;
export const MAX_H = 7;
export const MAX_PERIOD = 5;
export const MAX_FISH = 4;
/** Beats allowed over par: the budget. */
export const SPARE_BEATS = 3;
export const MIN_PAR = 6;
export const MAX_PAR = 30;
/** Search cap for the solver (par + spare can never exceed it). */
const MAX_BEATS = MAX_PAR + SPARE_BEATS;
/** The quality gate rejects ponds that a player planning this many beats ahead finishes within par + 1. */
export const PLANNER_DEPTH = 3;

/** One lily pad: up on beats t where t % period is in `up`. Period 1 is a rock (always up). */
export interface Pad {
  x: number;
  y: number;
  period: number;
  up: number[];
}

export interface Spot {
  x: number;
  y: number;
}

/** The payload. Row 0 is next to the far bank, row h-1 next to the near bank. */
export interface Puzzle {
  w: number;
  h: number;
  /** Column of the near bank the cat starts on; its first hop is onto (start, h-1). */
  start: number;
  pads: Pad[];
  fish: Spot[];
  /** Fewest beats to the far bank with every fish (checked by the solver). */
  par: number;
}

export type Move = "U" | "D" | "L" | "R" | "W";
export const MOVES: readonly Move[] = ["U", "D", "L", "R", "W"];

/** Where the cat is: a cell index (y * w + x), or a bank. */
export const NEAR = -1;
export const FAR = -2;

export interface Board {
  w: number;
  h: number;
  start: number;
  par: number;
  budget: number;
  /** Cell → its pad, if any. */
  pads: Map<number, Pad>;
  /** Cell → fish bit. */
  fish: Map<number, number>;
  allFish: number;
}

export interface Cat {
  pos: number;
  beat: number;
  /** Bitmask of fish picked up. */
  got: number;
}

export type RunEnd = "home" | "stuck" | "late";

export interface RunReplay {
  /** Where the cat stood on each beat (index = beat). */
  path: Cat[];
  /** How the run ended, or null if it is still going. */
  end: RunEnd | null;
}

export interface State {
  /** Finished runs (each ends home, stuck or late). */
  runs: Move[][];
  /** The run in progress. */
  current: Move[];
}

export type Status = "playing" | "won" | "lost";

export const cellOf = (b: { w: number }, x: number, y: number) => y * b.w + x;
export const xOf = (b: { w: number }, c: number) => c % b.w;
export const yOf = (b: { w: number }, c: number) => Math.floor(c / b.w);

export function isUp(pad: Pad, beat: number): boolean {
  return pad.up.includes(beat % pad.period);
}

/** Can the cat stand on `pos` on `beat`? */
export function standable(board: Board, pos: number, beat: number): boolean {
  if (pos === NEAR || pos === FAR) return true;
  const pad = board.pads.get(pos);
  return !!pad && isUp(pad, beat);
}

/** Where a move would take the cat (ignoring water and fish), or null if it leaves the pond sideways. */
export function target(board: Board, pos: number, move: Move): number | null {
  if (move === "W") return pos;
  if (pos === FAR) return null;
  if (pos === NEAR) return move === "U" ? cellOf(board, board.start, board.h - 1) : null;
  const x = xOf(board, pos);
  const y = yOf(board, pos);
  if (move === "U") return y === 0 ? FAR : pos - board.w;
  if (move === "D") return y === board.h - 1 ? null : pos + board.w;
  if (move === "L") return x === 0 ? null : pos - 1;
  return x === board.w - 1 ? null : pos + 1;
}

export type MoveProblem = "off" | "water" | "sinks" | "fish-left" | "done" | null;

/** Why `move` is not allowed for the cat right now, or null. */
export function moveProblem(board: Board, cat: Cat, move: Move): MoveProblem {
  if (cat.pos === FAR) return "done";
  const to = target(board, cat.pos, move);
  if (to === null) return "off";
  if (to === FAR && cat.got !== board.allFish) return "fish-left";
  if (to >= 0 && !board.pads.has(to)) return "water";
  if (!standable(board, to, cat.beat + 1)) return "sinks";
  return null;
}

export function apply(board: Board, cat: Cat, move: Move): Cat {
  const pos = target(board, cat.pos, move)!;
  const bit = board.fish.get(pos) ?? 0;
  return { pos, beat: cat.beat + 1, got: cat.got | bit };
}

export const START: Cat = { pos: NEAR, beat: 0, got: 0 };

const key = (c: Cat) => `${c.pos}|${c.got}`;

/**
 * Fewest beats from `cat` to the far bank with every fish, searching no further
 * than `cap` beats in total. Infinity if it can't be done by then.
 */
export function beatsToFinish(board: Board, cat: Cat, cap = MAX_BEATS): number {
  if (cat.pos === FAR) return 0;
  let layer = new Map<string, Cat>([[key(cat), cat]]);
  for (let t = cat.beat; t < cap; t++) {
    const next = new Map<string, Cat>();
    for (const c of layer.values()) {
      for (const m of MOVES) {
        if (moveProblem(board, c, m) !== null) continue;
        const n = apply(board, c, m);
        if (n.pos === FAR) return n.beat - cat.beat;
        next.set(key(n), n);
      }
    }
    if (next.size === 0) return Infinity;
    layer = next;
  }
  return Infinity;
}

/** One fastest route from `cat` (moves), or null. `noWait` forbids waiting. */
export function solve(board: Board, cat: Cat = START, cap = MAX_BEATS, noWait = false): Move[] | null {
  if (cat.pos === FAR) return [];
  let layer = new Map<string, { c: Cat; route: Move[] }>([[key(cat), { c: cat, route: [] }]]);
  for (let t = cat.beat; t < cap; t++) {
    const next = new Map<string, { c: Cat; route: Move[] }>();
    for (const { c, route } of layer.values()) {
      for (const m of MOVES) {
        if (noWait && m === "W") continue;
        if (moveProblem(board, c, m) !== null) continue;
        const n = apply(board, c, m);
        const r = [...route, m];
        if (n.pos === FAR) return r;
        if (!next.has(key(n))) next.set(key(n), { c: n, route: r });
      }
    }
    if (next.size === 0) return null;
    layer = next;
  }
  return null;
}

/** Is the far bank still reachable within the budget from here? */
export function canFinish(board: Board, cat: Cat): boolean {
  return cat.pos === FAR || cat.beat + beatsToFinish(board, cat, board.budget) <= board.budget;
}

/** Replay a run's moves from the near bank. Illegal moves stop the replay (they never come from the UI). */
export function replay(board: Board, moves: readonly Move[]): RunReplay & { valid: boolean } {
  let cat = START;
  const path: Cat[] = [cat];
  let end: RunEnd | null = canFinish(board, cat) ? null : "stuck";
  for (const m of moves) {
    if (end !== null || moveProblem(board, cat, m) !== null) return { path, end, valid: false };
    cat = apply(board, cat, m);
    path.push(cat);
    end = runEnd(board, cat);
  }
  return { path, end, valid: true };
}

/** Has the run ended with the cat here? */
export function runEnd(board: Board, cat: Cat): RunEnd | null {
  if (cat.pos === FAR) return "home";
  if (canFinish(board, cat)) return null;
  // Stuck: no move survives the next beat at all. Late: it survives, but the bank is too far now.
  const anyMove = MOVES.some((m) => moveProblem(board, cat, m) === null);
  return anyMove && cat.beat < board.budget ? "late" : "stuck";
}

// ------------------------------------------------------------------ puzzle

const isInt = (n: unknown, lo: number, hi: number): n is number => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;

/** Board from a structurally valid puzzle. */
export function boardOf(p: Puzzle): Board {
  const pads = new Map<number, Pad>();
  for (const pad of p.pads) pads.set(cellOf(p, pad.x, pad.y), pad);
  const fish = new Map<number, number>();
  p.fish.forEach((f, i) => fish.set(cellOf(p, f.x, f.y), 1 << i));
  return { w: p.w, h: p.h, start: p.start, par: p.par, budget: p.par + SPARE_BEATS, pads, fish, allFish: (1 << p.fish.length) - 1 };
}

/** Why a payload is unusable, or null if it's fine. Runs the solver to check par. */
export function puzzleProblem(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null) return "puzzle must be an object";
  const p = raw as Partial<Puzzle>;
  if (!isInt(p.w, MIN_SIZE, MAX_W) || !isInt(p.h, MIN_SIZE, MAX_H)) return `w must be ${MIN_SIZE}-${MAX_W} and h ${MIN_SIZE}-${MAX_H}`;
  const { w, h } = p;
  if (!isInt(p.start, 0, w - 1)) return "start must be a column of the pond";
  if (!Array.isArray(p.pads) || p.pads.length < 2) return "pads must be a list";
  const seen = new Set<number>();
  for (const pad of p.pads as unknown[]) {
    const q = pad as Partial<Pad>;
    if (typeof pad !== "object" || pad === null || !isInt(q.x, 0, w - 1) || !isInt(q.y, 0, h - 1)) return "every pad needs x and y inside the pond";
    if (!isInt(q.period, 1, MAX_PERIOD)) return `pad periods must be 1-${MAX_PERIOD}`;
    const period = q.period;
    if (!Array.isArray(q.up) || q.up.length === 0 || !q.up.every((b) => isInt(b, 0, period - 1))) return "pad up beats must be beats of its period";
    if (new Set(q.up).size !== q.up.length) return "pad up beats must not repeat";
    if (period > 1 && q.up.length === period) return "a pad that is always up must have period 1";
    const c = q.y * w + q.x;
    if (seen.has(c)) return "two pads share a spot";
    seen.add(c);
  }
  if (!Array.isArray(p.fish) || p.fish.length > MAX_FISH) return `fish must be a list of at most ${MAX_FISH}`;
  const fishSeen = new Set<number>();
  for (const f of p.fish as unknown[]) {
    const q = f as Partial<Spot>;
    if (typeof f !== "object" || f === null || !isInt(q.x, 0, w - 1) || !isInt(q.y, 0, h - 1)) return "every fish needs x and y inside the pond";
    const c = q.y * w + q.x;
    if (!seen.has(c)) return "every fish must sit on a pad";
    if (fishSeen.has(c)) return "two fish share a pad";
    fishSeen.add(c);
  }
  if (!isInt(p.par, MIN_PAR, MAX_PAR)) return `par must be ${MIN_PAR}-${MAX_PAR}`;
  const board = boardOf(p as Puzzle);
  const best = solve(board);
  if (!best) return "the far bank can't be reached with every fish";
  if (best.length !== p.par) return `par must be ${best.length} (the fastest route), not ${p.par}`;
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

// ------------------------------------------------------------------ state

/** Replay every run; finished runs are the ones that ended. */
export function runsOf(board: Board, state: State): RunReplay[] {
  return state.runs.map((r) => replay(board, r));
}

export function currentRun(board: Board, state: State): RunReplay {
  return replay(board, state.current);
}

export function catOf(board: Board, state: State): Cat {
  return currentRun(board, state).path.at(-1)!;
}

export function statusOf(board: Board, state: State, maxTries: number): Status {
  const runs = runsOf(board, state);
  if (runs.some((r) => r.end === "home")) return "won";
  return runs.length >= maxTries ? "lost" : "playing";
}

/** Make a move in the current run. Returns the new state (or null if refused). Ends the run when it's over. */
export function play(board: Board, state: State, move: Move, maxTries = Infinity): { state: State; problem: MoveProblem } {
  if (statusOf(board, state, maxTries) !== "playing") return { state, problem: "done" };
  const cat = catOf(board, state);
  const problem = moveProblem(board, cat, move);
  if (problem !== null) return { state, problem };
  const current = [...state.current, move];
  const end = runEnd(board, apply(board, cat, move));
  if (end === null) return { state: { runs: state.runs.map((r) => [...r]), current }, problem: null };
  return { state: { runs: [...state.runs.map((r) => [...r]), current], current: [] }, problem: null };
}

/** Attempts with par: par 100, then 80, 60 and 40 (Cleared) at the budget, par + SPARE_BEATS. */
export function scoreFor(beats: number, par: number): number {
  return solveScore(true, beats, par, par + SPARE_BEATS);
}

export const BEATS: readonly [string, string] = ["beat", "beats"];

export function shareBody(board: Board, state: State): string {
  const runs = runsOf(board, state);
  const lines = runs.map((r, i) => {
    const beats = r.path.length - 1;
    if (r.end === "home") {
      const over = beats - board.par;
      const marks = over <= 0 ? SHARE_EMOJI.hit.repeat(4) : SHARE_EMOJI.hit.repeat(Math.max(0, 4 - over)) + SHARE_EMOJI.near.repeat(Math.min(4, over));
      return `Run ${i + 1}: ${marks} ${beats} beats`;
    }
    return `Run ${i + 1}: 💦 splash on beat ${beats}`;
  });
  const fish = board.allFish === 0 ? "" : ` · ${"🐟".repeat(board.fish.size)}`;
  return [`${PAW} par ${board.par}${fish}`, ...lines].join("\n");
}

export function resultOf(board: Board, state: State, maxTries: number): CompleteResult | null {
  const status = statusOf(board, state, maxTries);
  if (status === "playing") return null;
  const runs = runsOf(board, state);
  const tries = Math.max(1, Math.min(maxTries, runs.length));
  const home = runs.find((r) => r.end === "home");
  const beats = home ? home.path.length - 1 : 0;
  const graded = grade({ score: home ? scoreFor(beats, board.par) : 0 });
  const scoreLabel = graded.outcome === "won" ? parLabel(beats, BEATS, board.par) : OUT_OF_TRIES;
  return { ...graded, tries, shareBody: shareBody(board, state), scoreLabel };
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, board: Board, maxTries: number): State {
  const s = saved as Partial<State> | null;
  const asMoves = (x: unknown): Move[] | null =>
    Array.isArray(x) && x.every((m) => typeof m === "string" && (MOVES as readonly string[]).includes(m)) ? [...(x as Move[])] : null;
  const runs: Move[][] = [];
  for (const r of Array.isArray(s?.runs) ? (s.runs as unknown[]) : []) {
    const moves = asMoves(r);
    if (!moves) continue;
    const rep = replay(board, moves);
    if (!rep.valid || rep.end === null) continue;
    runs.push(moves);
    if (runs.length >= maxTries || rep.end === "home") break;
  }
  const state: State = { runs, current: [] };
  if (statusOf(board, state, maxTries) !== "playing") return state;
  const current = asMoves(s?.current);
  if (current) {
    const rep = replay(board, current);
    if (rep.valid && rep.end === null) state.current = current;
  }
  return state;
}

// --------------------------------------------------------------- content

/** Canonical text of a pond, the same for a pond and its mirror image. */
export function layoutKey(p: Puzzle): string {
  const text = (mirror: boolean) => {
    const fx = (x: number) => (mirror ? p.w - 1 - x : x);
    const pads = p.pads
      .map((d) => `${fx(d.x)},${d.y}:${d.period}/${[...d.up].sort((a, b) => a - b).join(".")}`)
      .sort()
      .join(" ");
    const fish = p.fish
      .map((f) => `${fx(f.x)},${f.y}`)
      .sort()
      .join(" ");
    return `${p.w}x${p.h} s${fx(p.start)} | ${pads} | ${fish}`;
  };
  const a = text(false);
  const b = text(true);
  return a < b ? a : b;
}

/** The spatial route a player gets by ignoring the beats: shortest hops through each fish, never waiting. */
export function spatialRoute(board: Board): Move[] | null {
  // BFS over (cell, fish) without time: any route that ignores the cycles.
  const startCell = cellOf(board, board.start, board.h - 1);
  if (!board.pads.has(startCell)) return null;
  const seen = new Map<string, Move[]>();
  let layer: { pos: number; got: number; route: Move[] }[] = [{ pos: NEAR, got: 0, route: [] }];
  seen.set(`${NEAR}|0`, []);
  while (layer.length) {
    const next: typeof layer = [];
    for (const s of layer) {
      for (const m of ["U", "L", "R", "D"] as Move[]) {
        const to = target(board, s.pos, m);
        if (to === null || to === NEAR) continue;
        if (to === FAR) {
          if (s.got === board.allFish) return [...s.route, m];
          continue;
        }
        if (!board.pads.has(to)) continue;
        const got = s.got | (board.fish.get(to) ?? 0);
        const k = `${to}|${got}`;
        if (seen.has(k)) continue;
        const route = [...s.route, m];
        seen.set(k, route);
        next.push({ pos: to, got, route });
      }
    }
    layer = next;
  }
  return null;
}

/** Beats taken by following `route` on the map, waiting whenever the next pad is under water; null if that strands the cat. */
export function waitAlong(board: Board, route: readonly Move[]): number | null {
  let cat = START;
  let i = 0;
  while (i < route.length) {
    if (cat.beat > MAX_BEATS) return null;
    const m = route[i]!;
    if (moveProblem(board, cat, m) === null) {
      cat = apply(board, cat, m);
      i++;
    } else if (moveProblem(board, cat, "W") === null) cat = apply(board, cat, "W");
    else return null;
  }
  return cat.beat;
}

/** Hops on the map (ignoring the beats) from `pos` to the far bank through every fish not yet in `got`. */
const distances = new WeakMap<Board, Map<string, number>>();

export function mapDistance(board: Board, pos: number, got: number): number {
  if (pos === FAR) return 0;
  let cache = distances.get(board);
  if (!cache) distances.set(board, (cache = new Map()));
  const k = `${pos}|${got}`;
  let d = cache.get(k);
  if (d === undefined) cache.set(k, (d = mapDistanceUncached(board, pos, got)));
  return d;
}

function mapDistanceUncached(board: Board, pos: number, got: number): number {
  const seen = new Set<string>([`${pos}|${got}`]);
  let layer = [{ pos, got }];
  for (let d = 0; layer.length; d++) {
    const next: typeof layer = [];
    for (const s of layer) {
      for (const m of ["U", "D", "L", "R"] as Move[]) {
        const to = target(board, s.pos, m);
        if (to === null || to === NEAR) continue;
        if (to === FAR) {
          if (s.got === board.allFish) return d + 1;
          continue;
        }
        if (!board.pads.has(to)) continue;
        const g = s.got | (board.fish.get(to) ?? 0);
        const k = `${to}|${g}`;
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ pos: to, got: g });
      }
    }
    layer = next;
  }
  return Infinity;
}

/** The moves a greedy player would consider: any hop that gets closer on the map, else a wait, else anything. */
export function greedyMoves(board: Board, cat: Cat): Move[] {
  const moves = MOVES.filter((m) => moveProblem(board, cat, m) === null);
  const here = mapDistance(board, cat.pos, cat.got);
  const closer = moves.filter((m) => {
    if (m === "W") return false;
    const n = apply(board, cat, m);
    return mapDistance(board, n.pos, n.got) < here;
  });
  if (closer.length) return closer;
  return moves.includes("W") ? ["W"] : moves;
}

/** Fewest beats any greedy player (always closer on the map, else wait) can take, or null if every greedy run strands. */
export function greedyBest(board: Board): number | null {
  let layer = new Map<string, Cat>([[key(START), START]]);
  for (let t = 0; t < MAX_BEATS; t++) {
    const next = new Map<string, Cat>();
    for (const c of layer.values()) {
      for (const m of greedyMoves(board, c)) {
        const n = apply(board, c, m);
        if (n.pos === FAR) return n.beat;
        next.set(key(n), n);
      }
    }
    if (next.size === 0) return null;
    layer = next;
  }
  return null;
}

/**
 * How a person planning `depth` more beats rates standing here: the best
 * reachable (beats so far + hops left on the map), or 1000 when every line
 * strands the cat. Finishing scores below anything unfinished.
 */
export function plannerScore(board: Board, cat: Cat, depth: number): number {
  if (cat.pos === FAR) return -100 + cat.beat;
  const moves = MOVES.filter((m) => moveProblem(board, cat, m) === null);
  if (moves.length === 0) return 1000;
  if (depth === 0) return mapDistance(board, cat.pos, cat.got) + cat.beat;
  let best = Infinity;
  for (const m of moves) best = Math.min(best, plannerScore(board, apply(board, cat, m), depth - 1));
  return best;
}

/** The moves a `depth`-beat planner rates best (ties kept). */
export function plannerMoves(board: Board, cat: Cat, depth: number): Move[] {
  const moves = MOVES.filter((m) => moveProblem(board, cat, m) === null);
  let best = Infinity;
  let out: Move[] = [];
  for (const m of moves) {
    const v = plannerScore(board, apply(board, cat, m), depth - 1);
    if (v < best) {
      best = v;
      out = [m];
    } else if (v === best) out.push(m);
  }
  return out;
}

/** Fewest beats any `depth`-beat planner can take (luckiest tie-breaks), or null if all strand. */
export function plannerBest(board: Board, depth: number): number | null {
  let layer = new Map<string, Cat>([[key(START), START]]);
  for (let t = 0; t < MAX_BEATS; t++) {
    const next = new Map<string, Cat>();
    for (const c of layer.values()) {
      for (const m of plannerMoves(board, c, depth)) {
        const n = apply(board, c, m);
        if (n.pos === FAR) return n.beat;
        next.set(key(n), n);
      }
    }
    if (next.size === 0) return null;
    layer = next;
  }
  return null;
}


/**
 * Fairness and depth checks for a payload (the quality gate). Empty means the
 * pond is good enough to ship.
 */
export function qualityProblems(p: Puzzle): string[] {
  const out: string[] = [];
  const board = boardOf(p);
  const spatial = spatialRoute(board);
  if (spatial && replay(board, spatial).end === "home") out.push("the shortest route on the map works without looking at the beats");
  const waited = spatial ? waitAlong(board, spatial) : null;
  if (waited !== null && waited <= p.par + 1) out.push(`following the map's shortest route and waiting when blocked takes ${waited} beats (par ${p.par})`);
  const greedy = greedyBest(board);
  if (greedy !== null && greedy <= p.par + 1) out.push(`a greedy player (always closer on the map, else wait) can finish in ${greedy} beats (par ${p.par})`);
  const planner = plannerBest(board, PLANNER_DEPTH);
  if (planner !== null && planner <= p.par + 1) out.push(`planning ${PLANNER_DEPTH} beats ahead finishes in ${planner} beats (par ${p.par})`);
  const noWait = solve(board, START, MAX_BEATS, true);
  if (noWait && noWait.length <= p.par) out.push("par can be reached without ever waiting");
  if (p.par < 9) out.push("par is under 9 beats: too short to plan");
  if (p.fish.length < 1) out.push("a pond needs at least one fish");
  const cycles = new Set(p.pads.filter((d) => d.period > 1).map((d) => d.period));
  if (cycles.size < 2) out.push("use at least two different beat cycles");
  return out;
}

/** The how-to-play demo pond (not a real puzzle). Its par route is UWUURUU: wait once, then straight up via the fish. */
export const DEMO: Puzzle = {
  w: 4,
  h: 4,
  start: 1,
  pads: [
    { x: 1, y: 3, period: 1, up: [0] },
    { x: 1, y: 2, period: 2, up: [1] },
    { x: 2, y: 2, period: 3, up: [0, 1] },
    { x: 0, y: 2, period: 4, up: [0, 1] },
    { x: 1, y: 1, period: 1, up: [0] },
    { x: 0, y: 1, period: 3, up: [1, 2] },
    { x: 2, y: 1, period: 3, up: [2] },
    { x: 3, y: 1, period: 2, up: [0] },
    { x: 2, y: 0, period: 2, up: [0] },
    { x: 0, y: 0, period: 4, up: [2, 3] },
  ],
  fish: [{ x: 2, y: 1 }],
  par: 7,
};
export const DEMO_ROUTE: readonly Move[] = ["U", "W", "U", "U", "R", "U", "U"];
