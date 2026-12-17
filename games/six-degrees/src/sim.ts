/**
 * Difficulty bots for Six Degrees (see the purrhaps-game-generation skill,
 * references/depth-and-difficulty.md). Every bot is a policy over the real
 * rules in logic.ts, and outcomes are enumerated exactly (each branch weighted
 * by its probability), so the numbers are exact, not sampled. Test-only.
 */
import type { Puzzle } from "./content";
import { limit, options, scoreOf, shortest, status } from "./logic";

/** A policy: the chance of picking each next movie. */
type Policy = (p: Puzzle, path: string[]) => [movie: string, chance: number][];

const uniform = (movies: string[]): [string, number][] => movies.map((m) => [m, 1 / movies.length]);

function sharesActor(p: Puzzle, a: string, b: string) {
  return p.cast[a]!.some((actor) => p.cast[b]!.includes(actor));
}

export const BOTS: Record<string, Policy> = {
  /** Any legal link, uniformly. */
  random: (p, path) => uniform(options(p, path)),
  /** Takes the goal the moment it is offered; otherwise picks blindly. */
  naive: (p, path) => {
    const next = options(p, path);
    return next.includes(p.goal) ? [[p.goal, 1]] : uniform(next);
  },
  /**
   * Knows the goal's cast but never plans a trail through shared actors:
   * takes the goal, else any movie one hop from it, else picks blindly.
   */
  skipper: (p, path) => {
    const next = options(p, path);
    if (next.includes(p.goal)) return [[p.goal, 1]];
    const near = next.filter((m) => sharesActor(p, m, p.goal));
    return uniform(near.length ? near : next);
  },
  /**
   * A film fan: knows each offered movie's cast and the goal's, so it sees two
   * links ahead. Takes the goal, else a movie one or two links from it, else
   * picks blindly.
   */
  planner: (p, path) => {
    const next = options(p, path);
    if (next.includes(p.goal)) return [[p.goal, 1]];
    const near = next.filter((m) => sharesActor(p, m, p.goal));
    if (near.length) return uniform(near);
    const twoAway = next.filter((m) => options(p, [...path, m]).some((o) => sharesActor(p, o, p.goal)));
    return uniform(twoAway.length ? twoAway : next);
  },
  /** Knows the whole cast list and follows a shortest remaining trail. */
  strong: (p, path) => {
    const best = shortestFrom(p, path);
    return best ? [[best, 1]] : uniform(options(p, path));
  },
};

/** The next movie on a shortest trail from the end of `path` to the goal, if any. */
function shortestFrom(p: Puzzle, path: string[]): string | null {
  const queue: string[][] = [path];
  for (let at = queue.shift(); at; at = queue.shift()) {
    if (at.at(-1) === p.goal) return at[path.length] ?? null;
    for (const movie of options(p, at)) queue.push([...at, movie]);
  }
  return null;
}

export type Tier = "purrfect" | "great" | "good" | "cleared" | "missed";

export interface Summary {
  winRate: number;
  purrfectRate: number;
  medianLinks: number;
  medianScore: number;
  tiers: Partial<Record<Tier, number>>;
}

interface Outcome {
  won: boolean;
  links: number;
  score: number;
  perfect: boolean;
  chance: number;
}

function outcomes(p: Puzzle, policy: Policy, path: string[] = [], chance = 1): Outcome[] {
  if (status(p, path) !== "playing") {
    const s = scoreOf(p, path);
    return [{ won: status(p, path) === "won", links: path.length, score: s.score, perfect: s.perfect, chance }];
  }
  return policy(p, path).flatMap(([movie, c]) => outcomes(p, policy, [...path, movie], chance * c));
}

function median(xs: Outcome[], key: (o: Outcome) => number) {
  const sorted = [...xs].sort((a, b) => key(a) - key(b));
  let acc = 0;
  for (const o of sorted) {
    acc += o.chance;
    if (acc >= 0.5 - 1e-9) return key(o);
  }
  return key(sorted.at(-1)!);
}

const tierOf = (o: Outcome): Tier =>
  !o.won ? "missed" : o.perfect ? "purrfect" : o.score >= 80 ? "great" : o.score >= 60 ? "good" : "cleared";

const pct = (x: number) => Math.round(x * 1000) / 10;

export function simulate(p: Puzzle, policy: Policy): Summary {
  const all = outcomes(p, policy);
  const tiers: Partial<Record<Tier, number>> = {};
  for (const o of all) tiers[tierOf(o)] = (tiers[tierOf(o)] ?? 0) + o.chance;
  for (const t of Object.keys(tiers) as Tier[]) tiers[t] = pct(tiers[t]!);
  const sum = (f: (o: Outcome) => boolean) => all.filter(f).reduce((a, o) => a + o.chance, 0);
  return {
    winRate: pct(sum((o) => o.won)),
    purrfectRate: pct(sum((o) => o.perfect)),
    medianLinks: median(all, (o) => o.links),
    medianScore: median(all, (o) => o.score),
    tiers,
  };
}

export function simulateAll(p: Puzzle) {
  return Object.fromEntries(Object.entries(BOTS).map(([name, bot]) => [name, simulate(p, bot)])) as Record<
    keyof typeof BOTS,
    Summary
  >;
}

/** Gate failures for one puzzle against the depth-and-difficulty targets (rates in %). */
export function gateProblems(p: Puzzle): string[] {
  const { random, naive, skipper, strong } = simulateAll(p);
  const problems: string[] = [];
  if (random!.winRate > 5) problems.push(`random wins ${random!.winRate}% (> 5%)`);
  if (naive!.winRate > 40) problems.push(`naive wins ${naive!.winRate}% (> 40%)`);
  if (naive!.medianScore >= 60) problems.push(`naive median score ${naive!.medianScore} (≥ 60)`);
  const gap = strong!.winRate - skipper!.winRate >= 25 || skipper!.medianLinks - strong!.medianLinks >= 2;
  if (!gap) problems.push(`skipper wins ${skipper!.winRate}% vs strong ${strong!.winRate}% (gap < 25)`);
  if (strong!.winRate < 99 || strong!.purrfectRate < 99) problems.push("strong bot misses the shortest trail");
  if (limit - shortest(p).length < 2) problems.push("fewer than two spare links on the shortest trail");
  const tiers = new Set(Object.values(simulateAll(p)).flatMap((s) => Object.keys(s.tiers)));
  if (tiers.size < 3) problems.push(`outcomes cover ${tiers.size} Score tiers (< 3)`);
  return problems;
}
