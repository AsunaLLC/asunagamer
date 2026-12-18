/**
 * Bots for Biscuit Beat's difficulty simulations (difficulty.test.ts and
 * playtest.test.ts). They tap against the real judging in logic.ts. Test-only:
 * nothing in the game bundle imports this file.
 */
import { type Puzzle, pawIndex, resultOf, sectionNotes, sectionSpan, SLOTS, type State, stepMs, type Tap } from "./logic";

export type Rand = () => number;

/** Small seeded PRNG so runs are reproducible. */
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal sample (Box-Muller). */
export function gauss(r: Rand): number {
  const u = Math.max(r(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

/** A bot turns one section into taps. */
export type Bot = (puzzle: Puzzle, s: number, r: Rand) => Tap[];

function inSpan(puzzle: Puzzle, s: number, taps: Tap[]): Tap[] {
  const { from, to } = sectionSpan(puzzle, s);
  return taps.filter(([t]) => t >= from && t < to).sort((a, b) => a[0] - b[0]);
}

export interface Player {
  /** Timing spread, ms. */
  sigma: number;
  /** Chance of kneading a FLIP note with the printed paw anyway. */
  flipErr: number;
  /** Never swaps on FLIP laps. */
  ignoresFlip?: boolean;
  /** Constant lateness, ms: an uncalibrated screen or speaker. */
  bias?: number;
  /**
   * Human load model: timing loosens on fast runs of notes (short gaps),
   * same-paw repeats and off-beat notes after a rest; swaps slip more on a lap
   * whose card just changed and on busier rings, and a COPY lap right after a
   * FLIP lap sometimes forgets to swap back. Without it every note is equally
   * hard, so tempo and density wouldn't matter.
   */
  load?: boolean;
}

/** Timing multiplier for one note under the load model. */
function loadFactor(gap: number, sameHandRun: boolean, offbeatAfterRest: boolean): number {
  const fast = Math.min(1, Math.max(0, (600 - gap) / 400));
  return (1 + 0.6 * fast) * (sameHandRun ? 1.25 : 1) * (offbeatAfterRest ? 1.15 : 1);
}

export const player = (p: Player): Bot => (puzzle, s, r) => {
  const section = puzzle.sections[s]!;
  const prints = [...section.ring].filter((c) => c !== ".").length;
  const step = stepMs(puzzle.tempo);
  let prev: { t: number; paw: string } | null = null;
  const taps = sectionNotes(puzzle, s).map((n): Tap => {
    let sigma = p.sigma;
    let slip = n.flip ? p.flipErr : 0;
    if (p.load) {
      const gap = prev ? n.t - prev.t : Infinity;
      const sameHandRun = !!prev && prev.paw === n.paw && gap <= step * 1.01;
      const offbeatAfterRest = n.slot % 2 === 1 && section.ring[n.slot - 1] === ".";
      sigma *= loadFactor(gap, sameHandRun, offbeatAfterRest);
      const before = n.lap > 0 ? section.cards[n.lap - 1] : null;
      const busy = prints / 4;
      if (n.flip) slip = p.flipErr * busy * (before !== "F" ? 2 : 1);
      else slip = before === "F" ? p.flipErr * busy : 0;
    }
    // Roll only where a slip is possible, so seeded runs stay comparable between versions.
    const roll = p.load ? slip > 0 : n.flip;
    const slipped = p.ignoresFlip ? n.flip : roll && r() < slip;
    // A slip uses the other mapping: the printed paw on a flip lap, the swapped paw on a copy lap.
    const paw = slipped ? (n.flip ? n.shown : n.shown === "L" ? "R" : "L") : n.paw;
    prev = { t: n.t, paw: n.paw };
    return [n.t + (p.bias ?? 0) + gauss(r) * sigma, pawIndex(paw)];
  });
  return inSpan(puzzle, s, taps);
};

/** Random: as many taps as there are prints, anywhere in the section, either paw. */
export const randomBot: Bot = (puzzle, s, r) => {
  const { from, to } = sectionSpan(puzzle, s);
  return inSpan(
    puzzle,
    s,
    sectionNotes(puzzle, s).map(() => [from + r() * (to - from), r() < 0.5 ? 0 : 1]),
  );
};

/** Naive: ignores the prints and kneads every beat, left-right-left-right, with good timing. */
export const naiveBot: Bot = (puzzle, s, r) => {
  const step = stepMs(puzzle.tempo);
  const laps = puzzle.sections[s]!.cards.length;
  const taps: Tap[] = [];
  for (let k = 0; k < laps * SLOTS; k += 2) taps.push([k * step + gauss(r) * 25, (k / 2) % 2 === 0 ? 0 : 1]);
  return inSpan(puzzle, s, taps);
};

/** Masher: both paws on every eighth note, so every print gets a tap. */
export const masherBot: Bot = (puzzle, s, r) => {
  const step = stepMs(puzzle.tempo);
  const laps = puzzle.sections[s]!.cards.length;
  const taps: Tap[] = [];
  for (let k = 0; k < laps * SLOTS; k++) taps.push([k * step + gauss(r) * 20, 0], [k * step + gauss(r) * 20, 1]);
  return inSpan(puzzle, s, taps);
};

export interface Run {
  won: boolean;
  score: number;
  perfect: boolean;
}

export function play(puzzle: Puzzle, bot: Bot, r: Rand): Run {
  const state: State = { v: 1, offsetMs: 0, sections: puzzle.sections.map((_, s) => bot(puzzle, s, r)) };
  const result = resultOf(puzzle, state)!;
  return { won: result.outcome === "won", score: result.score ?? 0, perfect: !!result.perfect };
}

const tier = (x: Run) =>
  !x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";

export interface Stats {
  winRate: number;
  /** Good or better: a score of 60 or more. */
  goodRate: number;
  perfectRate: number;
  medianScore: number;
  tiers: string;
}

export function summarizeRuns(runs: Run[]): Stats {
  const scores = runs.map((x) => x.score).sort((a, b) => a - b);
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    goodRate: runs.filter((x) => x.won && x.score >= 60).length / runs.length,
    perfectRate: runs.filter((x) => x.perfect).length / runs.length,
    medianScore: scores[Math.floor(scores.length / 2)]!,
    tiers: JSON.stringify(tiers),
  };
}
