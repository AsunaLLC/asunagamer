/**
 * Difficulty simulation for the playtest levels (content/playtest/common-thread.json).
 *
 * Common Thread is content-bound: how hard a puzzle is depends on how readily
 * each clue brings the answer to mind. So each level carries a hand-ranked
 * association lexicon, most familiar partner first, including the decoys a
 * player is likely to try. Simulated players recall partners with a probability
 * that falls with rank, recognise a fit more easily than they recall it, and
 * play the real rules from logic.ts. Numbers are recorded in PLAYTEST.md.
 */
import { describe, expect, it } from "vitest";
import { parsePuzzle } from "./content";
import { hints, normalize, type Puzzle, resultOf, type State, statusOf } from "./logic";

const MAX_TRIES = 5; // keep in step with package.json purrhaps.maxTries
const PLAYERS = 400;

/** Partners of each clue, most familiar first. Keyed by answer, then clue. */
const LEXICON: Record<string, Record<string, string[]>> = {
  paper: {
    sand: ["castle", "box", "paper", "stone", "bag", "storm", "quick", "bank", "dune", "pit", "bar", "dollar", "board"],
    wall: ["paper", "fire", "flower", "stone", "dry", "sea", "pay", "brick", "street", "great", "board", "ball"],
    weight: ["light", "heavy", "over", "dead", "body", "feather", "paper", "counter", "under", "middle", "welter", "net"],
    news: ["paper", "letter", "room", "cast", "flash", "anchor", "feed", "stand", "reel", "agent", "fake", "good"],
  },
  table: {
    time: ["line", "zone", "out", "table", "frame", "machine", "bomb", "keeper", "piece", "lapse", "over", "travel", "night", "half"],
    coffee: ["shop", "cup", "table", "bean", "break", "maker", "mug", "pot", "house", "cake", "black", "iced"],
    turn: ["over", "around", "table", "off", "key", "coat", "out", "pike", "stile", "back", "down", "signal"],
    tennis: ["court", "ball", "table", "racket", "lawn", "elbow", "player", "shoes", "match"],
  },
  horse: {
    dark: ["chocolate", "matter", "side", "room", "night", "ages", "web", "horse", "knight", "star", "mode"],
    power: ["point", "plant", "house", "nap", "outage", "line", "super", "will", "horse", "man", "fire", "brain", "flower", "over", "ball"],
    sea: ["food", "side", "shell", "weed", "gull", "horse", "lion", "level", "salt", "star", "sick", "breeze", "bed", "over"],
    shoe: ["lace", "box", "horse", "snow", "string", "horn", "tree", "shop", "polish", "over"],
  },
};

const VOCAB = [...new Set(Object.values(LEXICON).flatMap((l) => Object.values(l).flat()))];

// ---------------------------------------------------------------- helpers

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

interface Level {
  name: string;
  puzzle: Puzzle;
}
const file = import.meta.glob<{ game: string; levels: { name: string; puzzle: unknown }[] }>("../../../content/playtest/common-thread.json", {
  eager: true,
  import: "default",
});
const LEVELS: Level[] = Object.values(file).flatMap((f) => f.levels.map((l) => ({ name: l.name, puzzle: parsePuzzle(l.puzzle) })));

/** What one player can bring to mind and recognise for one puzzle. */
interface Mind {
  /** Partners recalled per clue, in the order they come to mind. */
  recalled: Record<string, string[]>;
  /** Whether the player recognises "clue + word" as a real phrase when they think of it. */
  knows(clue: string, word: string): boolean;
  /** Familiarity of a word with a clue: lower is more familiar. */
  rank(clue: string, word: string): number;
  ideas: number;
}

interface Skill {
  recall: number; // chance of recalling the most familiar partner
  decay: number; // recall multiplier per rank
  recognise: number; // chance of recognising a listed partner once it's in mind
  jitter: number; // how much the perceived order differs from the lexicon order
  ideas: number; // partners per clue weighed for the first guess; two more after each miss
}
const TYPICAL: Skill = { recall: 0.95, decay: 0.88, recognise: 0.85, jitter: 2, ideas: 3 };
const EXPERT: Skill = { recall: 1, decay: 1, recognise: 1, jitter: 0, ideas: Infinity };

function mind(lex: Record<string, string[]>, skill: Skill, r: Rand): Mind {
  const known = new Map<string, boolean>();
  const perceived = new Map<string, number>();
  const recalled: Record<string, string[]> = {};
  for (const [clue, words] of Object.entries(lex)) {
    words.forEach((w, i) => perceived.set(`${clue}:${w}`, i + (r() - 0.5) * 2 * skill.jitter));
    recalled[clue] = words
      .filter((_, i) => r() < skill.recall * skill.decay ** i)
      .sort((a, b) => perceived.get(`${clue}:${a}`)! - perceived.get(`${clue}:${b}`)!);
  }
  return {
    recalled,
    knows(clue, word) {
      const key = `${clue}:${word}`;
      if (!known.has(key)) known.set(key, !!lex[clue]?.includes(word) && (recalled[clue]!.includes(word) || r() < skill.recognise));
      return known.get(key)!;
    },
    rank: (clue, word) => perceived.get(`${clue}:${word}`) ?? 99,
    ideas: skill.ideas,
  };
}

type Bot = (puzzle: Puzzle, state: State, m: Mind, r: Rand) => string;

function shownClues(puzzle: Puzzle, state: State, useHints: boolean) {
  const misses = state.guesses.length; // every earlier guess was a miss, or the game would be over
  const h = hints(puzzle, useHints ? misses : 0);
  return { clues: h.clues.map(normalize), length: useHints ? h.length : null, first: useHints ? h.first?.toLowerCase() ?? null : null };
}

/**
 * Think of partners of the shown clues, keep what the hints allow, guess the word that fits the most clues.
 * Players weigh only a few ideas per clue at first and dig deeper after each miss.
 */
function threadGuess(puzzle: Puzzle, state: State, m: Mind, useHints: boolean, lex: Record<string, string[]>): string {
  const { clues, length, first } = shownClues(puzzle, state, useHints);
  const tried = new Set(state.guesses.map(normalize));
  const allowed = (w: string) => !tried.has(w) && (length === null || w.length === length) && (first === null || w.startsWith(first));
  const ideas = (budget: number) => [...new Set(clues.flatMap((c) => (m.recalled[c] ?? []).slice(0, budget)))].filter(allowed);
  let pool = ideas(m.ideas + 2 * state.guesses.length);
  if (pool.length === 0) pool = ideas(Infinity);
  // With the length and first letter in hand, a player can search past free recall.
  if (pool.length === 0 && first !== null) pool = [...new Set(clues.flatMap((c) => lex[c] ?? []))].filter(allowed);
  if (pool.length === 0) return "pass";
  const fit = (w: string) => clues.filter((c) => m.knows(c, w)).length;
  const fam = (w: string) => Math.min(...clues.map((c) => (m.knows(c, w) ? m.rank(c, w) : 99)));
  return pool.sort((a, b) => fit(b) - fit(a) || fam(a) - fam(b))[0]!;
}

const bots: Record<string, { skill: Skill; bot: (lex: Record<string, string[]>) => Bot }> = {
  /** Any word from the game's whole vocabulary. */
  random: { skill: TYPICAL, bot: () => (_p, state, _m, r) => {
    const tried = new Set(state.guesses);
    const left = VOCAB.filter((w) => !tried.has(w));
    return left[Math.floor(r() * left.length)]!;
  } },
  /** The first word one clue brings to mind, one clue at a time; never checks the others or reads hints. */
  naive: { skill: TYPICAL, bot: () => (puzzle, state, m) => {
    const tried = new Set(state.guesses);
    const order = hints(puzzle, state.guesses.length).clues.map(normalize);
    for (let i = state.guesses.length; i < state.guesses.length + 40; i++) {
      const clue = order[i % order.length]!;
      const w = m.recalled[clue]?.find((x) => !tried.has(x));
      if (w) return w;
    }
    return "pass";
  } },
  /** Looks for a common thread, but ignores the hints: never reads the fourth clue, the length or the first letter. */
  skipper: { skill: TYPICAL, bot: (lex) => (puzzle, state, m) => threadGuess(puzzle, state, m, false, lex) },
  /** A typical player: common thread across the shown clues, plus every hint. */
  typical: { skill: TYPICAL, bot: (lex) => (puzzle, state, m) => threadGuess(puzzle, state, m, true, lex) },
  /** Knows every association in the lexicon and uses every hint. */
  strong: { skill: EXPERT, bot: (lex) => (puzzle, state, m) => threadGuess(puzzle, state, m, true, lex) },
};

const tierOf = (won: boolean, score: number) =>
  !won ? "missed" : score === 100 ? "purrfect" : score >= 80 ? "great" : score >= 60 ? "good" : "cleared";

function simulate(level: Level, name: keyof typeof bots, seed: number) {
  const lex = LEXICON[normalize(level.puzzle.answer)]!;
  const { skill, bot } = bots[name]!;
  const play = bot(lex);
  const r = rng(seed);
  const runs = Array.from({ length: name === "strong" ? 1 : name === "random" ? PLAYERS * 5 : PLAYERS }, () => {
    const m = mind(lex, skill, r);
    const state: State = { guesses: [] };
    while (statusOf(state, level.puzzle, MAX_TRIES) === "playing") state.guesses.push(play(level.puzzle, state, m, r));
    const res = resultOf(state, level.puzzle, MAX_TRIES);
    return { won: res.outcome === "won", tries: res.tries, score: res.score ?? 0 };
  });
  const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tierOf(x.won, x.score)] = (tiers[tierOf(x.won, x.score)] ?? 0) + 1;
  const won = runs.filter((x) => x.won);
  return {
    winRate: won.length / runs.length,
    medianTriesWhenWon: won.length ? sorted(won.map((x) => x.tries))[Math.floor(won.length / 2)]! : null,
    meanScore: Math.round(runs.reduce((s, x) => s + x.score, 0) / runs.length),
    tiers,
  };
}

// ------------------------------------------------------------- the targets

describe("playtest difficulty", () => {
  it("covers three levels, each with a lexicon whose only four-clue fit is the answer", () => {
    expect(LEVELS).toHaveLength(3);
    for (const { puzzle } of LEVELS) {
      const lex = LEXICON[normalize(puzzle.answer)];
      expect(lex, puzzle.answer).toBeDefined();
      expect(Object.keys(lex!)).toEqual(puzzle.clues.map(normalize));
      const fitsAll = VOCAB.filter((w) => puzzle.clues.every((c) => lex![normalize(c)]!.includes(w)));
      expect(fitsAll).toEqual([normalize(puzzle.answer)]);
    }
  });

  const table = LEVELS.map((level, i) => ({
    level,
    random: simulate(level, "random", 100 + i),
    naive: simulate(level, "naive", 200 + i),
    skipper: simulate(level, "skipper", 300 + i),
    typical: simulate(level, "typical", 400 + i),
    strong: simulate(level, "strong", 500 + i),
  }));
  for (const row of table) {
    console.log(`\n${row.level.name} (${row.level.puzzle.answer})`);
    console.table(Object.fromEntries(["random", "naive", "skipper", "typical", "strong"].map((k) => {
      const s = row[k as "random"];
      return [k, { winRate: s.winRate, medianTriesWhenWon: s.medianTriesWhenWon, meanScore: s.meanScore, ...s.tiers }];
    })));
  }

  it.each(table)("$level.name: random play rarely wins", ({ random }) => expect(random.winRate).toBeLessThanOrEqual(0.05));
  it.each(table)("$level.name: a strong player wins with lives to spare", ({ strong }) => {
    expect(strong.winRate).toBe(1);
    expect(MAX_TRIES - strong.medianTriesWhenWon!).toBeGreaterThanOrEqual(2);
  });
  it.each(table)("$level.name: a typical player usually gets there (fair)", ({ typical }) => expect(typical.winRate).toBeGreaterThanOrEqual(0.85));
  it.each(table)("$level.name: the hints matter (ignoring them is worse)", ({ skipper, typical }) => {
    expect(typical.winRate).toBeGreaterThan(skipper.winRate);
  });
  it("the typical and hard levels beat one-clue-at-a-time guessing", () => {
    for (const row of table.slice(1)) expect(row.naive.winRate).toBeLessThanOrEqual(0.4);
  });
  it("levels get harder in order, and typical results spread over at least three tiers", () => {
    const means = table.map((row) => row.typical.meanScore);
    expect(means).toEqual([...means].sort((a, b) => b - a));
    expect(new Set(means).size).toBe(3);
    expect(new Set(table.flatMap((row) => Object.keys(row.typical.tiers))).size).toBeGreaterThanOrEqual(3);
  });
});
