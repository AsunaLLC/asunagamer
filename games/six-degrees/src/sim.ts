/**
 * Difficulty bots for Reel Prowl (see the purrhaps-game-generation skill,
 * references/depth-and-difficulty.md). Bots play the real rules in logic.ts;
 * runs are seeded, so the numbers are reproducible. Test-only.
 */
import type { Puzzle } from "./content";
import { apply, canUndo, distance, fresh, link, limit, type Move, options, type Play, scoreOf, shortest, status } from "./logic";

type Rand = () => number;

/** Small seeded PRNG (mulberry32). */
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;

/**
 * The bots ask for the same distances and options thousands of times, so both
 * are memoized per puzzle and trail. Results are identical to the plain calls.
 */
const memo = new WeakMap<Puzzle, { distance: Map<string, number | null>; options: Map<string, string[]> }>();
function cacheOf(p: Puzzle) {
  let c = memo.get(p);
  if (!c) memo.set(p, (c = { distance: new Map(), options: new Map() }));
  return c;
}
function distanceOf(p: Puzzle, trail: string[]): number | null {
  const c = cacheOf(p).distance;
  const key = trail.join("\n");
  if (!c.has(key)) c.set(key, distance(p, trail));
  return c.get(key)!;
}
function optionsOf(p: Puzzle, trail: string[]): string[] {
  const c = cacheOf(p).options;
  const key = trail.join("\n");
  if (!c.has(key)) c.set(key, options(p, trail));
  return c.get(key)!;
}
const sharesActor = (p: Puzzle, a: string, b: string) => link(p, a, b) !== undefined;

/** A bot: given the game so far, its next move. Made fresh for every run so it can remember. */
type Bot = (p: Puzzle, r: Rand) => (play: Play) => Move;

/** Takes the goal when offered, otherwise one of `preferred` (or any option), undoing at dead ends. */
function forward(p: Puzzle, play: Play, r: Rand, preferred: (movie: string) => boolean = () => true): Move {
  const next = optionsOf(p, play.trail);
  if (next.includes(p.goal)) return p.goal;
  if (!next.length) return null;
  const good = next.filter(preferred);
  return pick(good.length ? good : next, r);
}

/**
 * Uses the distance shown after every pick: keeps a pick that got closer,
 * undoes one that didn't and tries another movie from the same place.
 */
function feedbackBot(choose: (p: Puzzle, play: Play, untried: string[], r: Rand) => string): Bot {
  return (p, r) => {
    const tried = new Map<string, Set<string>>();
    return (play) => {
      const here = play.trail.slice(0, -1);
      const last = play.trail.at(-1);
      if (last !== undefined) {
        const before = distanceOf(p, here);
        const now = distanceOf(p, play.trail);
        if (now === null || before === null || now >= before) {
          const key = here.join("\n");
          tried.set(key, (tried.get(key) ?? new Set()).add(last));
          return null;
        }
      }
      const next = optionsOf(p, play.trail);
      if (next.includes(p.goal)) return p.goal;
      const done = tried.get(play.trail.join("\n")) ?? new Set();
      const untried = next.filter((m) => !done.has(m));
      if (!untried.length) return canUndo(p, play) ? null : pick(next, r);
      return choose(p, play, untried, r);
    };
  };
}

export const BOTS: Record<string, Bot> = {
  /** Any legal move: a pick or an undo, uniformly. */
  random: (p, r) => (play) => {
    const moves: Move[] = [...optionsOf(p, play.trail), ...(canUndo(p, play) ? [null] : [])];
    return pick(moves, r);
  },
  /** Picks blindly, takes the goal when offered, and undoes only at dead ends. Ignores the distance. */
  naive: (p, r) => (play) => forward(p, play, r),
  /**
   * Knows the goal's cast (it is on screen) but never reads the distance or
   * undoes a pick that went the wrong way: the core mechanic, skipped.
   */
  skipper: (p, r) => (play) => forward(p, play, r, (m) => sharesActor(p, m, p.goal)),
  /** No film knowledge at all: tries movies in random order and keeps one only if the distance drops. */
  prober: feedbackBot((_p, _play, untried, r) => pick(untried, r)),
  /** A film fan who sees two links ahead, and reads the distance too. */
  fan: feedbackBot((p, play, untried, r) => {
    const near = untried.filter((m) => sharesActor(p, m, p.goal));
    if (near.length) return pick(near, r);
    const twoAway = untried.filter((m) => optionsOf(p, [...play.trail, m]).some((o) => sharesActor(p, o, p.goal)));
    return pick(twoAway.length ? twoAway : untried, r);
  }),
  /** Knows the whole cast list and follows the shortest trail. */
  strong: (p) => {
    const best = shortest(p);
    return (play) => best[play.trail.length]!;
  },
};

export type Tier = "purrfect" | "great" | "good" | "cleared" | "missed";

export interface Summary {
  /** Percentages. */
  winRate: number;
  purrfectRate: number;
  medianPicks: number;
  medianScore: number;
  tiers: Partial<Record<Tier, number>>;
}

interface Run {
  won: boolean;
  picks: number;
  score: number;
  perfect: boolean;
}

export function playOnce(p: Puzzle, bot: Bot, r: Rand): Run {
  const next = bot(p, r);
  let play = fresh();
  while (status(p, play) === "playing") play = apply(p, play, next(play));
  const s = scoreOf(p, play);
  return { won: status(p, play) === "won", picks: play.picks, score: s.score, perfect: s.perfect };
}

const tierOf = (x: Run): Tier =>
  !x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
const pct = (x: number) => Math.round(x * 1000) / 10;
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

export const RUNS = 2000;

export function simulate(p: Puzzle, bot: Bot, seed: number, runs = RUNS): Summary {
  const r = rng(seed);
  const all = Array.from({ length: runs }, () => playOnce(p, bot, r));
  const tiers: Partial<Record<Tier, number>> = {};
  for (const x of all) tiers[tierOf(x)] = (tiers[tierOf(x)] ?? 0) + 1;
  for (const t of Object.keys(tiers) as Tier[]) tiers[t] = pct(tiers[t]! / runs);
  return {
    winRate: pct(all.filter((x) => x.won).length / runs),
    purrfectRate: pct(all.filter((x) => x.perfect).length / runs),
    medianPicks: median(all.map((x) => x.picks)),
    medianScore: median(all.map((x) => x.score)),
    tiers,
  };
}

export function simulateAll(p: Puzzle, runs = RUNS) {
  return Object.fromEntries(Object.entries(BOTS).map(([name, bot], i) => [name, simulate(p, bot, 101 + i, runs)])) as Record<
    keyof typeof BOTS,
    Summary
  >;
}

/** Gate failures for one puzzle against the depth-and-difficulty targets (rates in %). */
export function gateProblems(p: Puzzle, runs = RUNS, sims = simulateAll(p, runs)): string[] {
  const { random, naive, skipper, fan, strong } = sims as Record<string, Summary>;
  const problems: string[] = [];
  if (random!.winRate > 5) problems.push(`random wins ${random!.winRate}% (> 5%)`);
  if (naive!.winRate > 40) problems.push(`naive wins ${naive!.winRate}% (> 40%)`);
  if (naive!.medianScore >= 60) problems.push(`naive median score ${naive!.medianScore} (≥ 60)`);
  const gap = strong!.winRate - skipper!.winRate >= 25 || skipper!.medianPicks - strong!.medianPicks >= 2;
  if (!gap) problems.push(`skipper wins ${skipper!.winRate}% vs strong ${strong!.winRate}% (gap < 25)`);
  if (strong!.winRate < 99 || strong!.purrfectRate < 99) problems.push("strong bot misses the shortest trail");
  if (limit - strong!.medianPicks < 1) problems.push("no spare pick on the shortest trail");
  // One spare pick (Dec 2026): a film fan who reads the distance gets there about half the time.
  if (fan!.winRate < 30) problems.push(`fan wins only ${fan!.winRate}% (< 30%)`);
  if (fan!.winRate > 85) problems.push(`fan wins ${fan!.winRate}% (> 85%): too easy`);
  const tiers = new Set(Object.values(sims).flatMap((s) => Object.keys(s.tiers)));
  if (tiers.size < 3) problems.push(`outcomes cover ${tiers.size} Score tiers (< 3)`);
  return problems;
}
