/**
 * Bot players for Shelf Esteem's difficulty simulations (difficulty.test.ts
 * for generated daily shelves, playtest.test.ts for the playtest levels).
 * DOM-free and never bundled into the game.
 *
 * A memory game's bots differ in what they remember from the one look,
 * sampled per run, and in how well they use the marks:
 *
 * - random: remembers nothing; puts random things in random cubbies the UI allows.
 * - naive: a casual glance (about 3 of 8 cubbies, often fooled by colour
 *   twins); keeps what it remembers, guesses the rest, doesn't reason about decoys.
 * - skipper: never looks at the shelf (skips the core mechanic) but plays the
 *   marks perfectly: proven things first, decoy odds from wrong marks.
 * - typical: about 4–5 of 8 cubbies from a 15 s look, then reasons like the skipper.
 * - strong: about 6–7 of 8, rarely fooled by twins, reasons like the skipper.
 * - expert: perfect memory (shows Purrfect is reachable).
 *
 * Recall is scaled by the shelf's load (see `loaded`): fewer things or a
 * longer look help, more things or a shorter look hurt. At the daily size (8
 * things, 15 s) the scale is exactly 1.
 *
 * The UI itself refuses cubbies the marks have ruled out, so every bot gets
 * that bookkeeping for free, as players do.
 */
import {
  type Board,
  canPlace,
  COLORS,
  COLS,
  CUBBIES,
  emptyLayout,
  foundAt,
  KINDS,
  type Layout,
  lockedLayout,
  parseThing,
  provenReal,
  type Puzzle,
  resultOf,
  ROWS,
  rowOf,
  ruledOut,
  type State,
  statusOf,
} from "./logic";

export const MAX_TRIES = 4; // keep in step with package.json purrhaps.maxTries

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Rand = () => number;
const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;
function shuffled<T>(xs: readonly T[], r: Rand): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Shelves made the way daily content is: 8 things, 2 twins and 2 strangers, 15 s. */
export function generated(count: number, r: Rand = rng(1)): Puzzle[] {
  const out: Puzzle[] = [];
  const colors = Object.keys(COLORS);
  while (out.length < count) {
    const kinds = shuffled(Object.keys(KINDS), r);
    const things = kinds.slice(0, 8).map((k) => `${k}-${pick(colors, r)}`);
    const twins = shuffled(things, r)
      .slice(0, 2)
      .map((id) => {
        const t = parseThing(id)!;
        return `${t.kind}-${pick(colors.filter((c) => c !== t.color), r)}`;
      });
    const strangers = kinds.slice(8, 10).map((k) => `${k}-${pick(colors, r)}`);
    // 2–4 things per shelf.
    let perRow: number[];
    do perRow = [2 + Math.floor(r() * 3), 2 + Math.floor(r() * 3), 0].map((n, i, a) => (i < 2 ? n : 8 - a[0]! - a[1]!));
    while (perRow[2]! < 2 || perRow[2]! > 4);
    const shelf: (string | null)[][] = [];
    let next = 0;
    for (let row = 0; row < ROWS; row++) {
      const cols = shuffled([0, 1, 2, 3], r).slice(0, perRow[row]!);
      shelf.push(Array.from({ length: COLS }, (_, c) => (cols.includes(c) ? things[next++]! : null)));
    }
    out.push({ seconds: 15, shelf, decoys: shuffled([...twins, ...strangers], r) });
  }
  return out;
}

// ------------------------------------------------------------------ memory

export interface MemoryParams {
  /** Chance to remember a thing's exact cubby. */
  spot: number;
  /** Otherwise, chance to remember just its shelf. */
  shelf: number;
  /** Chance to remember whether a thing (or a stranger) was there at all, without its place. */
  seen: number;
  /** Chance to know which of two colour twins it was. */
  twin: number;
  /** Chance an "exact" memory is really the cubby next door. */
  slip: number;
  /** Chance to remember that a cubby was filled, without what was in it. */
  filled: number;
  /** Recall that doesn't depend on the shelf's load (no memory, or perfect memory). */
  exact?: boolean;
}

export const NONE: MemoryParams = { spot: 0, shelf: 0, seen: 0, twin: 0, slip: 0, filled: 0, exact: true };
export const NAIVE: MemoryParams = { spot: 0.3, shelf: 0.15, seen: 0.5, twin: 0.3, slip: 0.25, filled: 0.2 };
export const TYPICAL: MemoryParams = { spot: 0.55, shelf: 0.25, seen: 0.8, twin: 0.5, slip: 0.15, filled: 0.5 };
export const STRONG: MemoryParams = { spot: 0.8, shelf: 0.15, seen: 0.95, twin: 0.85, slip: 0.05, filled: 0.8 };
export const PERFECT: MemoryParams = { spot: 1, shelf: 0, seen: 1, twin: 1, slip: 0, filled: 1, exact: true };

/**
 * How much of a shelf a look lets you hold, relative to the daily size: in
 * proportion to 8 / things (a fixed budget shared by more things), and to the
 * square root of seconds / 15 (more rehearsal, with diminishing returns).
 * A modelling assumption, not a measurement; clamped to 0.5–1.5.
 */
export function loadScale(board: Board): number {
  return Math.min(1.5, Math.max(0.5, Math.sqrt(board.seconds / 15) * (8 / board.things)));
}

/** `m` adjusted for this shelf's load. Identical to `m` at 8 things and 15 s. */
export function loaded(m: MemoryParams, board: Board): MemoryParams {
  const f = loadScale(board);
  if (m.exact || f === 1) return m;
  const spot = Math.min(0.97, m.spot * f);
  return {
    spot,
    shelf: Math.min(1 - spot, m.shelf),
    seen: Math.min(0.98, m.seen * f),
    twin: Math.min(0.95, m.twin * f),
    slip: Math.min(0.5, m.slip / f),
    filled: Math.min(0.95, m.filled * f),
  };
}

interface Belief {
  cubby?: number;
  row?: number;
  /** Prior that the thing was on the shelf. */
  p: number;
}

interface Memory {
  beliefs: Map<string, Belief>;
  /** Cubbies remembered as filled. */
  filled: Set<number>;
}

export function remember(board: Board, m: MemoryParams, r: Rand): Memory {
  const beliefs = new Map<string, Belief>(board.floor.map((id) => [id, { p: 0.5 }]));
  for (const [id, home] of board.home) {
    let belief: Belief;
    const u = r();
    if (u < m.spot) {
      let cubby = home;
      if (r() < m.slip) {
        const col = home % COLS;
        const side = col === 0 ? 1 : col === COLS - 1 ? -1 : r() < 0.5 ? -1 : 1;
        cubby = home + side;
      }
      belief = { cubby, row: rowOf(cubby), p: 0.95 };
    } else if (u < m.spot + m.shelf) belief = { row: rowOf(home), p: 0.95 };
    else belief = { p: r() < m.seen ? 0.85 : 0.5 };
    // A colour twin on the floor can steal the memory.
    const kind = parseThing(id)!.kind;
    const twin = board.floor.find((x) => x !== id && !board.home.has(x) && parseThing(x)!.kind === kind);
    if (twin && r() > m.twin && r() < 0.5) {
      beliefs.set(twin, belief);
      beliefs.set(id, { p: 0.5 });
    } else beliefs.set(id, belief);
  }
  for (const id of board.floor) {
    if (board.home.has(id)) continue;
    const isTwinTarget = beliefs.get(id)!.p !== 0.5;
    if (!isTwinTarget && r() < m.seen) beliefs.set(id, { p: 0.1 });
  }
  const filled = new Set<number>();
  for (const home of board.home.values()) if (r() < m.filled) filled.add(home);
  return { beliefs, filled };
}

const twinsOf = (board: Board, id: string) =>
  board.floor.filter((x) => x !== id && parseThing(x)!.kind === parseThing(id)!.kind);

// -------------------------------------------------------------------- bots

export type Bot = (board: Board, checks: Layout[], memory: Memory, r: Rand) => Layout;

/** Fill the shelf: things in priority order, each to its best allowed empty cubby. */
function fill(board: Board, checks: Layout[], order: string[], prefer: (id: string, cubby: number) => number, r: Rand): Layout {
  const found = foundAt(checks, board);
  for (let attempt = 0; attempt < 200; attempt++) {
    const layout = lockedLayout(checks, board);
    let need = board.things - found.size;
    const queue = attempt === 0 ? order : shuffled(order, r);
    for (const id of queue) {
      if (need === 0) break;
      const options: number[] = [];
      for (let c = 0; c < CUBBIES; c++) if (layout[c] === null && canPlace(id, c, checks, board)) options.push(c);
      if (!options.length) continue;
      const best = Math.max(...options.map((c) => prefer(id, c)));
      layout[pick(options.filter((c) => prefer(id, c) === best), r)] = id;
      need--;
    }
    if (need === 0) return layout;
  }
  throw new Error("no legal shelf found");
}

export const randomBot: Bot = (board, checks, _b, r) => {
  const found = foundAt(checks, board);
  return fill(board, checks, shuffled(board.floor.filter((id) => !found.has(id)), r), () => 0, r);
};

/**
 * Memory first; `infer` adds what the marks say: decoy odds from wrong marks,
 * and a remembered spot that comes back wrong passes to the thing's colour twin.
 */
export const thinker =
  (infer: boolean): Bot =>
  (board, checks, memory, r) => {
    const found = foundAt(checks, board);
    const proven = provenReal(checks, board);
    const beliefs = new Map(memory.beliefs);
    if (infer) {
      for (const [id, b] of memory.beliefs) {
        if (b.row === undefined || found.has(id) || proven.has(id)) continue;
        const out = ruledOut(id, checks, board);
        const wrongRow = [0, 1, 2, 3].every((c) => out.has(b.row! * COLS + c));
        const twin = twinsOf(board, id).find((x) => !found.has(x) && !ruledOut(x, checks, board).has(b.cubby ?? b.row! * COLS));
        if (wrongRow && twin) {
          beliefs.set(twin, { ...b });
          beliefs.set(id, { p: 0.3 });
        }
      }
    }
    const odds = new Map<string, number>();
    for (const id of board.floor) {
      if (found.has(id)) continue;
      const b = beliefs.get(id)!;
      let p = b.p;
      if (infer) {
        if (proven.has(id)) p = 1;
        else {
          const out = ruledOut(id, checks, board);
          let rowsLeft = 0;
          for (let row = 0; row < ROWS; row++) {
            if ([0, 1, 2, 3].some((c) => !out.has(row * COLS + c))) rowsLeft++;
          }
          p = (p * rowsLeft) / 3 / ((p * rowsLeft) / 3 + (1 - p));
        }
      }
      odds.set(id, p + r() * 0.01);
    }
    const order = [...odds.keys()].sort((a, b) => odds.get(b)! - odds.get(a)!);
    const prefer = (id: string, c: number) => {
      const b = beliefs.get(id)!;
      const filledHint = b.row === undefined && memory.filled.has(c) ? 0.5 : 0;
      return (b.cubby === c ? 2 : 0) + (b.row === rowOf(c) ? 1 : 0) + filledHint;
    };
    return fill(board, checks, order, prefer, r);
  };

// ---------------------------------------------------------------- harness

interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

function play(board: Board, bot: Bot, params: MemoryParams, r: Rand): Run {
  const memory = remember(board, loaded(params, board), r);
  const state: State = { looked: true, checks: [], draft: emptyLayout() };
  while (statusOf(state, board, MAX_TRIES) === "playing") state.checks.push(bot(board, state.checks, memory, r));
  const result = resultOf(state, board, MAX_TRIES)!;
  return { won: result.outcome === "won", tries: result.tries, score: result.score ?? 0, perfect: !!result.perfect };
}

export interface Summary {
  winRate: number;
  /** Good or better. */
  goodRate: number;
  medianTries: number;
  medianScore: number;
  perfect: number;
  tiers: Record<string, number>;
}

function summarize(runs: Run[]): Summary {
  const sorted = runs.map((x) => x.tries).sort((a, b) => a - b);
  const tier = (x: Run) =>
    !x.won ? "missed" : x.perfect || x.score === 100 ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  const scores = runs.map((x) => x.score).sort((a, b) => a - b);
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    goodRate: runs.filter((x) => x.won && x.score >= 60).length / runs.length,
    medianTries: sorted[Math.floor(sorted.length / 2)]!,
    medianScore: scores[Math.floor(scores.length / 2)]!,
    perfect: runs.filter((x) => x.perfect).length / runs.length,
    tiers,
  };
}

export function simulate(boards: readonly Board[], bot: Bot, memory: MemoryParams, seed: number, runsPerBoard: number): Summary {
  const r = rng(seed);
  const runs: Run[] = [];
  for (const board of boards) for (let i = 0; i < runsPerBoard; i++) runs.push(play(board, bot, memory, r));
  return summarize(runs);
}

export type Profile = Record<"random" | "naive" | "skipper" | "typical" | "strong" | "expert", Summary>;

/** Every bot on `boards`, `runsPerBoard` times each, with fixed seeds. */
export function profile(boards: readonly Board[], runsPerBoard: number): Profile {
  return {
    random: simulate(boards, randomBot, NONE, 11, runsPerBoard),
    naive: simulate(boards, thinker(false), NAIVE, 12, runsPerBoard),
    skipper: simulate(boards, thinker(true), NONE, 13, runsPerBoard),
    typical: simulate(boards, thinker(true), TYPICAL, 14, runsPerBoard),
    strong: simulate(boards, thinker(true), STRONG, 15, runsPerBoard),
    expert: simulate(boards, thinker(true), PERFECT, 16, runsPerBoard),
  };
}

/** The gates from the purrhaps-game-generation skill (references/depth-and-difficulty.md). Empty when all pass. */
export function gateFailures(p: Profile): string[] {
  const out: string[] = [];
  if (p.random.winRate > 0.1) out.push(`random wins ${p.random.winRate}`);
  // Over 30% accuracy clears it, so a naive memory scrapes a clear; it rarely reaches Good.
  if (p.naive.goodRate > 0.25) out.push(`naive reaches Good ${p.naive.goodRate}`);
  if (p.strong.winRate - p.skipper.winRate < 0.25) out.push("memory isn't necessary");
  if (p.strong.winRate < 0.99) out.push(`strong wins only ${p.strong.winRate}`);
  if (MAX_TRIES - p.strong.medianTries < 2) out.push(`strong median ${p.strong.medianTries} of ${MAX_TRIES} checks`);
  if (p.strong.perfect === 0) out.push("strong never Purrfect");
  if (p.expert.perfect !== 1) out.push("perfect memory isn't always Purrfect");
  const tiers = new Set([p.random, p.naive, p.skipper, p.typical, p.strong].flatMap((s) => Object.keys(s.tiers)));
  if (tiers.size < 3) out.push(`only ${tiers.size} Score tiers`);
  return out;
}

/** A compact table row for console output and PLAYTEST.md. */
export function rows(p: Profile) {
  return Object.fromEntries(
    Object.entries(p).map(([k, s]) => [
      k,
      {
        win: `${(s.winRate * 100).toFixed(1)}%`,
        checks: s.medianTries,
        score: s.medianScore,
        "purrfect rate": `${(s.perfect * 100).toFixed(1)}%`,
        ...Object.fromEntries(["purrfect", "great", "good", "cleared", "missed"].map((t) => [t, s.tiers[t] ?? 0])),
      },
    ]),
  );
}
