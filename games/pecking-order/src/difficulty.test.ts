/**
 * Difficulty simulation for Purrecedence (see the purrhaps-game-generation
 * skill, references/depth-and-difficulty.md). Bots play the real rules from
 * logic.ts on every level in content/levels/pecking-order.json and the test
 * asserts the depth targets, including the Typical-player difficulty gate.
 *
 * Knowledge model: a player's hunch about each item is its true position in
 * the puzzle's value range (0 = smallest, 1 = largest) plus Gaussian noise of
 * HUNCH_SD, drawn once per player. Close values are therefore easy to confuse,
 * and more items mean more chances to.
 *
 * Run with SIM_REPORT=1 to print the numbers recorded in LEVELS.md.
 */
import { describe, expect, it } from "vitest";
import { markOrder, type Puzzle, resultOf, type State, statusOf } from "./logic";

const MAX_TRIES = 3; // keep in step with package.json purrhaps.maxTries
const RUNS = Number(process.env.SIM_RUNS ?? 300);
/** How far off a typical player's sense of each item is, as a fraction of the range. */
const HUNCH_SD = 0.2;
/** Extra wobble when a player who ignores the colours second-guesses their hunch each try. */
const WOBBLE_SD = 0.1;
/** A typical player's hunch is rougher than Strong's (like Ranked's typical bot, ±35% against ±10%). */
const TYPICAL_SD = 0.3;
/**
 * Typical's win band per level, easiest first. l1 is a true warm-up (about 85%)
 * and l2 sits between it and the daily band (40-70%) that l3 meets.
 */
const TYPICAL_WIN: readonly (readonly [number, number])[] = [
  [0.75, 0.95],
  [0.65, 0.82],
  [0.4, 0.7],
];
/** Blind's ceiling per level. Five items are few enough that careful elimination alone often wins the warm-up. */
const BLIND_MAX = [0.6, 0.3, 0.3];

const levels = Object.values(
  import.meta.glob<{ game: string; levels: { id: string; name: string; puzzle: Puzzle }[] }>("../../../content/levels/pecking-order.json", {
    eager: true,
    import: "default",
  }),
).flatMap((f) => f.levels);

// ---------------------------------------------------------------- helpers

type Bot = (puzzle: Puzzle, r: Rand) => (state: State) => number[];
const start = (puzzle: Puzzle) => puzzle.items.map((_, i) => i);

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;

function gauss(r: Rand): number {
  return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}

function shuffle<T>(xs: T[], r: Rand): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const permsCache = new Map<number, number[][]>();
function perms(n: number): number[][] {
  const hit = permsCache.get(n);
  if (hit) return hit;
  let out: number[][] = [[]];
  for (let k = 0; k < n; k++) out = out.flatMap((p) => Array.from({ length: p.length + 1 }, (_, i) => [...p.slice(0, i), k, ...p.slice(i)]));
  permsCache.set(n, out);
  return out;
}

/** True positions scaled to 0..1, plus this player's error. */
function hunch(puzzle: Puzzle, r: Rand, sd: number): number[] {
  const vs = puzzle.items.map((i) => i.value);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  return vs.map((v) => (v - lo) / (hi - lo) + sd * gauss(r));
}

const byBelief = (belief: number[]) => belief.map((_, i) => i).sort((a, b) => belief[a]! - belief[b]!);

/** Each slot's mark as 0 (hit), 1 (near) or 2 (miss), packed base 3. `rank[item]` is the item's true slot. */
function code(guess: number[], rank: number[]): number {
  let c = 0;
  for (let pos = 0; pos < guess.length; pos++) c = c * 3 + (rank[guess[pos]!] === pos ? 0 : 2);
  return c;
}

/**
 * Tracks the orders that would have produced every mark seen so far,
 * filtering only by submissions it hasn't seen yet.
 */
function tracker(puzzle: Puzzle) {
  const all = perms(puzzle.items.length).map((order) => {
    const rank: number[] = [];
    order.forEach((item, pos) => (rank[item] = pos));
    return { order, rank };
  });
  const real = (g: number[]) => markOrder(g, puzzle).reduce((c, m) => c * 3 + (m === "hit" ? 0 : m === "near" ? 1 : 2), 0);
  let fits = all;
  let seen = 0;
  return (state: State) => {
    for (; seen < state.guesses.length; seen++) {
      const g = state.guesses[seen]!;
      const want = real(g);
      fits = fits.filter((c) => code(g, c.rank) === want);
    }
    return fits.map((c) => c.order);
  };
}

/** Footrule distance between two orders. */
function distance(a: number[], b: number[]): number {
  const pos = new Map(b.map((item, i) => [item, i]));
  return a.reduce((sum, item, i) => sum + Math.abs(i - pos.get(item)!), 0);
}

// ---------------------------------------------------------------- bots


const BOTS = ["random", "naive", "skipper", "typical", "strong", "blind"] as const;
type BotName = (typeof BOTS)[number];

const bots: Record<BotName, Bot> = {
  /** Submits a random order every time. */
  random: (puzzle, r) => () => shuffle(start(puzzle), r),
  /** No knowledge, no inference: keeps purple cards where they are and shuffles the rest. */
  naive: (puzzle, r) => (state) => {
    const last = state.guesses.at(-1);
    if (!last) return start(puzzle);
    const marks = markOrder(last, puzzle);
    const loose = shuffle(
      last.filter((_, i) => marks[i] !== "hit"),
      r,
    );
    return last.map((item, i) => (marks[i] === "hit" ? item : loose.shift()!));
  },
  /** Knows the topic as well as Strong but never reads the colours: re-sorts by a second-guessed hunch each try. */
  skipper: (puzzle, r) => {
    const belief = hunch(puzzle, r, HUNCH_SD);
    return () => byBelief(belief.map((b) => b + WOBBLE_SD * gauss(r)));
  },
  /**
   * A decent person: a rougher hunch than Strong's, reads the colours but doesn't search every order.
   * Keeps the purple rows, re-sorts the grey ones by a second-guessed hunch into the
   * grey slots, and won't put a row back where the last submission marked it grey.
   */
  typical: (puzzle, r) => {
    const belief = hunch(puzzle, r, TYPICAL_SD);
    const n = puzzle.items.length;
    return (state) => {
      const greyAt = Array.from({ length: n }, () => new Set<number>());
      const last = state.guesses.at(-1);
      if (!last) return byBelief(belief);
      // Only the last submission's colours are on the rows; earlier ones are just squares in the history.
      const marks = markOrder(last, puzzle);
      marks.forEach((m, pos) => m === "miss" && greyAt[last[pos]!]!.add(pos));
      const slots = marks.flatMap((m, pos) => (m === "hit" ? [] : [pos]));
      const wobbled = belief.map((b) => b + WOBBLE_SD * gauss(r));
      const loose = last.filter((_, pos) => marks[pos] !== "hit").sort((a, b) => wobbled[a]! - wobbled[b]!);
      // One pass of swaps: a row sitting where it was already grey trades with the nearest row that fits.
      for (let i = 0; i < loose.length; i++) {
        if (!greyAt[loose[i]!]!.has(slots[i]!)) continue;
        for (let d = 1; d < loose.length; d++) {
          const j = [i + d, i - d].find((k) => k >= 0 && k < loose.length && !greyAt[loose[i]!]!.has(slots[k]!) && !greyAt[loose[k]!]!.has(slots[i]!));
          if (j === undefined) continue;
          [loose[i], loose[j]] = [loose[j]!, loose[i]!];
          break;
        }
      }
      const next = [...last];
      slots.forEach((pos, i) => (next[pos] = loose[i]!));
      return next;
    };
  },
  /** Same knowledge, reads every colour: plays the order closest to its hunch that fits all marks so far. */
  strong: (puzzle, r) => {
    const guess = byBelief(hunch(puzzle, r, HUNCH_SD));
    const consistent = tracker(puzzle);
    return (state) => {
      if (state.guesses.length === 0) return guess;
      const fits = consistent(state);
      let best = fits[0]!;
      for (const c of fits) if (distance(c, guess) < distance(best, guess)) best = c;
      return best;
    };
  },
  /** No knowledge at all, reads every colour: plays any order that fits. Shows the game is fair without trivia. */
  blind: (puzzle, r) => {
    const consistent = tracker(puzzle);
    return (state) => {
      if (state.guesses.length === 0) return start(puzzle);
      const fits = consistent(state);
      return fits[Math.floor(r() * fits.length)]!;
    };
  },
};

interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

function play(puzzle: Puzzle, bot: Bot, r: Rand): Run {
  const next = bot(puzzle, r);
  const state: State = { guesses: [] };
  while (statusOf(state, puzzle, MAX_TRIES) === "playing") state.guesses.push(next(state));
  const result = resultOf(state, puzzle, MAX_TRIES);
  return { won: result.outcome === "won", tries: result.tries, score: result.score ?? 0, perfect: !!result.perfect };
}

const tierOf = (x: Run) =>
  !x.won ? "missed" : x.perfect || x.score === 100 ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";

function summarize(runs: Run[]) {
  const tries = runs.filter((x) => x.won).map((x) => x.tries).sort((a, b) => a - b);
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tierOf(x)] = (tiers[tierOf(x)] ?? 0) + 1;
  const scores = runs.map((x) => x.score).sort((a, b) => a - b);
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    /** Fully sorted within the lives (a nearly sorted finish only clears it). */
    sortRate: runs.filter((x) => x.won && x.score >= 40).length / runs.length,
    /** Median tries among wins (lost runs always use every paw). */
    medianTries: tries[Math.floor(tries.length / 2)] ?? MAX_TRIES,
    medianScore: scores[Math.floor(scores.length / 2)]!,
    tiers,
  };
}

type Summary = ReturnType<typeof summarize>;

function simulate(puzzle: Puzzle, seed: number): Record<BotName, Summary> {
  const out = {} as Record<BotName, Summary>;
  BOTS.forEach((name, k) => {
    const r = rng(seed * 101 + k);
    out[name] = summarize(Array.from({ length: RUNS }, () => play(puzzle, bots[name], r)));
  });
  return out;
}

/** A stable seed per level, so reordering the file doesn't change its numbers. */
const seedOf = (name: string) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// ---------------------------------------------------------------- targets

describe.each(levels.map((l, i) => [l.name, l.puzzle, i] as const))("difficulty: %s", (name, puzzle, i) => {
  const sim = simulate(puzzle, seedOf(name));
  if (process.env.SIM_REPORT) {
    const pct = (x: number) => `${Math.round(x * 100)}%`;
    console.log(
      `\n${name} (${puzzle.items.length} items)\n` +
        Object.entries(sim)
          .map(
            ([bot, s]) =>
              `  ${bot.padEnd(8)} win ${pct(s.winRate).padStart(4)}  median tries ${s.medianTries}  median score ${String(s.medianScore).padStart(3)}  ` +
              ["purrfect", "great", "good", "cleared", "missed"].map((t) => `${t} ${pct((s.tiers[t] ?? 0) / RUNS)}`).join(" · "),
          )
          .join("\n"),
    );
  }

  it("random play is Knocked off at least 90% of the time", () => {
    expect(sim.random.winRate).toBeLessThanOrEqual(0.1);
  });
  it("the naive heuristic often fails", () => {
    expect(sim.naive.winRate).toBeLessThanOrEqual(0.4);
    expect(sim.naive.medianScore).toBeLessThan(60);
  });
  it("reading the colours is necessary", () => {
    const muchLessWins = sim.strong.winRate - sim.skipper.winRate >= 0.25;
    const muchSlower = sim.skipper.medianTries - sim.strong.medianTries >= 2;
    expect(muchLessWins || muchSlower).toBe(true);
  });
  it("a strong player nearly always wins, sometimes perfectly", () => {
    // Three tries and right-or-not marks: knowing the topic matters. Guessing
    // with no knowledge (blind) rarely gets there.
    expect(sim.strong.winRate).toBeGreaterThanOrEqual(0.95);
    expect(MAX_TRIES - sim.strong.medianTries).toBeGreaterThanOrEqual(1);
    expect(sim.strong.tiers.purrfect ?? 0).toBeGreaterThan(0);
    expect(sim.blind.sortRate).toBeLessThanOrEqual(BLIND_MAX[i] ?? 0.3);
  });
  it("a typical player wins within the level's band and rarely perfectly", () => {
    const [min, max] = TYPICAL_WIN[i] ?? [0.4, 0.7];
    // The bands are for a full sort; a nearly sorted finish also clears it.
    expect(sim.typical.sortRate).toBeGreaterThanOrEqual(min);
    expect(sim.typical.sortRate).toBeLessThanOrEqual(max);
    // Purrfect (sorted on the first try) is well under a quarter of its wins.
    expect((sim.typical.tiers.purrfect ?? 0) / RUNS).toBeLessThan(sim.typical.winRate / 4);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set((["naive", "skipper", "strong"] as const).flatMap((b) => Object.keys(sim[b].tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
