/**
 * Bot players for the difficulty simulations of the daily puzzles and the
 * levels, and for `qualityProblems` in content.ts. They play the real rules
 * from logic.ts.
 *
 * Reading the drawing is the core mechanic, so the bots differ in how much
 * of each machine they understand: `understands(q)` knows each link of a
 * chain with probability q and otherwise guesses, always reasoning perfectly
 * from where earlier runs jammed. The skipper is `understands(0)` and the
 * solver `understands(1)`.
 */
import {
  choicesOf,
  knowledgeOf,
  type Machine,
  partOf,
  pawsOf,
  type Puzzle,
  resultOf,
  type Run,
  type State,
  statusOf,
} from "./logic";

export type Rand = () => number;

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

function shuffle<T>(xs: readonly T[], r: Rand): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** A bot sees the puzzle and the game so far and lays out one run. */
export type Bot = (puzzle: Puzzle, state: State, r: Rand) => Run;
/** Makes a fresh bot for one game (so per-game understanding stays fixed). */
export type BotMaker = (puzzle: Puzzle, r: Rand) => Bot;

function nextMachine(puzzle: Puzzle, state: State): number {
  return puzzle.machines.findIndex((_, i) => !knowledgeOf(state, puzzle, i).solved);
}

const repeats = (state: State, machine: number, links: string[]) =>
  state.runs.some((x) => x.machine === machine && x.links.every((l, i) => l === links[i]));

/** Random: any layout it hasn't run before, with no memory of what jammed. */
export const randomBot: BotMaker = () => (puzzle, state, r) => {
  const machine = nextMachine(puzzle, state);
  const m = puzzle.machines[machine]!;
  for (;;) {
    const links = shuffle(choicesOf(m), r).slice(0, m.chain.length);
    if (!repeats(state, machine, links)) return { machine, links };
  }
};

/**
 * Naive: follows the drawing by proximity, each part to the nearest unused one,
 * keeping only the links a run showed working. When that repeats, it shuffles
 * the rest; it never reasons about where earlier runs jammed.
 */
export const naiveBot: BotMaker = () => (puzzle, state, r) => {
  const machine = nextMachine(puzzle, state);
  const m = puzzle.machines[machine]!;
  const known = knowledgeOf(state, puzzle, machine).known;
  const links = m.chain.slice(0, known);
  const dist = (a: string, b: string) => {
    const p = partOf(m, a)!;
    const q = partOf(m, b)!;
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  while (links.length < m.chain.length) {
    const from = links.at(-1) ?? m.start;
    const rest = choicesOf(m).filter((c) => !links.includes(c));
    links.push(rest.sort((a, b) => dist(from, a) - dist(from, b))[0]!);
  }
  if (!repeats(state, machine, links)) return { machine, links };
  for (;;) {
    const rest = shuffle(choicesOf(m).filter((c) => !m.chain.slice(0, known).includes(c)), r);
    const guess = [...m.chain.slice(0, known), ...rest.slice(0, m.chain.length - known)];
    if (!repeats(state, machine, guess)) return { machine, links: guess };
  }
};

/** A layout that respects everything the runs have shown, with known links in place and the rest guessed. */
function consistentGuess(m: Machine, knownLinks: boolean[], knowledge: ReturnType<typeof knowledgeOf>, r: Rand): string[] {
  const links: (string | null)[] = m.chain.map((c, i) => (i < knowledge.known || knownLinks[i] ? c : null));
  const used = new Set(links.filter((l): l is string => l !== null));
  for (let i = 0; i < links.length; i++) {
    if (links[i] !== null) continue;
    const options = choicesOf(m).filter((c) => !used.has(c) && !knowledge.jammed[i]!.includes(c));
    const choice = options.length ? pick(options, r) : pick(choicesOf(m).filter((c) => !used.has(c)), r);
    links[i] = choice;
    used.add(choice);
  }
  return links as string[];
}

/** Understands each link with probability `q`, reasons perfectly from jams, and guesses the rest. */
export function understands(q: number): BotMaker {
  return (puzzle, r) => {
    const knows = puzzle.machines.map((m) => m.chain.map(() => r() < q));
    return (p, state, rr) => {
      const machine = nextMachine(p, state);
      const m = p.machines[machine]!;
      const knowledge = knowledgeOf(state, p, machine);
      for (let tries = 0; ; tries++) {
        // A layout it already ran can only happen when a guess collides; reshuffle the guesses.
        const links = consistentGuess(m, tries < 20 ? knows[machine]! : m.chain.map(() => false), knowledge, rr);
        if (!repeats(state, machine, links)) return { machine, links };
      }
    };
  };
}

/** Never reads the drawing: brute force from the jams alone (the mechanic-skipper). */
export const skipperBot = understands(0);
export const typicalBot = understands(0.6);
/** Reads nine links in ten. */
export const sharpBot = understands(0.9);
/** Reads every link: the solver, and the "strong" bot of the skill's targets. */
export const solverBot = understands(1);

export interface Stats {
  /** Cleared or better: more than half the machines working. */
  winRate: number;
  /** Every machine working. */
  allRate: number;
  medianTries: number;
  medianScore: number;
  perfectRate: number;
  tiers: Record<string, number>;
}

export function tierOf(won: boolean, perfect: boolean, score: number): string {
  if (!won) return "missed";
  if (perfect || score === 100) return "purrfect";
  return score >= 80 ? "great" : score >= 60 ? "good" : "cleared";
}

/** Play every puzzle once with a fresh bot. */
export function simulate(puzzles: readonly Puzzle[], maker: BotMaker, seed: number, maxTries: number): Stats {
  const r = rng(seed);
  const results = puzzles.map((puzzle) => {
    const bot = maker(puzzle, r);
    const state: State = { runs: [] };
    while (statusOf(state, puzzle, maxTries) === "playing") state.runs.push(bot(puzzle, state, r));
    return resultOf(state, puzzle, maxTries)!;
  });
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tiers: Record<string, number> = {};
  for (const x of results) {
    const t = tierOf(x.outcome === "won", x.perfect, x.score);
    tiers[t] = (tiers[t] ?? 0) + 1;
  }
  return {
    winRate: results.filter((x) => x.outcome === "won").length / results.length,
    allRate: results.filter((x) => x.scoreLabel.includes("run")).length / results.length,
    medianTries: median(results.map((x) => x.tries)),
    medianScore: median(results.map((x) => x.score)),
    perfectRate: results.filter((x) => x.perfect).length / results.length,
    tiers,
  };
}

export const BOTS = {
  random: randomBot,
  naive: naiveBot,
  skipper: skipperBot,
  typical: typicalBot,
  sharp: sharpBot,
  solver: solverBot,
} as const satisfies Record<string, BotMaker>;
export type BotName = keyof typeof BOTS;

/** Every bot plays `runs` games of one puzzle; fixed seeds, so the numbers never change between checks. */
export function measure(puzzle: Puzzle, maxTries: number, runs: number): Record<BotName, Stats> {
  const games = Array<Puzzle>(runs).fill(puzzle);
  const names = Object.keys(BOTS) as BotName[];
  return Object.fromEntries(names.map((name, i) => [name, simulate(games, BOTS[name], 11 + i, maxTries)])) as Record<BotName, Stats>;
}

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

/**
 * The depth bar (purrhaps-game-generation, references/depth-and-difficulty.md)
 * for one puzzle's bot results; empty when it passes.
 */
export function depthProblems(stats: Record<BotName, Stats>, puzzle: Puzzle, maxTries: number): string[] {
  const { random, naive, skipper, typical, sharp, solver } = stats;
  const problems: string[] = [];
  // The chance line: random play is Knocked off at least 90% of the time. The rest measure
  // every machine working, since more than half working already clears it.
  if (random.winRate > 0.1) problems.push(`random play clears it ${pct(random.winRate)}; at most 10%`);
  if (naive.allRate > 0.4) problems.push(`following the drawing part to nearest part gets every machine working ${pct(naive.allRate)}; at most 40% (move a decoy closer)`);
  if (solver.allRate - skipper.allRate < 0.25 || sharp.allRate - skipper.allRate < 0.25) {
    problems.push(`brute force from the jams alone gets every machine working ${pct(skipper.allRate)}: reading the drawing must beat it by 25 points`);
  }
  if (solver.allRate < 0.99 || solver.perfectRate < 1 || pawsOf(puzzle, maxTries) - solver.medianTries < 2) {
    problems.push("a player who reads every link must get every machine working on one run each with two tries to spare");
  }
  if (sharp.allRate < 0.9) problems.push(`a sharp reader gets every machine working only ${pct(sharp.allRate)}; at least 90%`);
  const tiers = new Set([naive, skipper, typical, sharp].flatMap((s) => Object.keys(s.tiers)));
  if (tiers.size < 3) problems.push(`results land in ${tiers.size} Score tiers; at least 3`);
  return problems;
}

/** Synthetic machines of the same shape, for checking the rules beyond the hand-made puzzles. */
export function syntheticPuzzle(r: Rand, image: (i: number) => string): Puzzle {
  const ids = "ABCDEFGH";
  const machines: Machine[] = [0, 1, 2].map((i) => {
    const links = 2 + Math.floor(r() * 3);
    const decoys = 2 + Math.floor(r() * Math.min(3, 8 - 1 - links - 1));
    const n = 1 + links + decoys;
    const parts = Array.from({ length: n }, (_, j) => ({ id: ids[j]!, name: `Part ${j}`, x: r() * 100, y: r() * 100 }));
    const order = shuffle(parts.map((p) => p.id), r);
    return {
      image: image(i),
      title: `Machine ${i}`,
      patent: `${100 + i},000`,
      year: 1900,
      inventors: "Bot",
      figure: "Fig. 1",
      action: "Turn it",
      job: "work",
      parts,
      start: order[0]!,
      chain: order.slice(1, 1 + links),
      note: "Synthetic.",
    };
  });
  return { machines, source: "Synthetic" };
}
