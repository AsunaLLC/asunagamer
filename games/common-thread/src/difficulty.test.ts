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
import { hints, normalize, type Puzzle, resultOf, type Round, type RoundPlay, roundsPlayed, type State, statusOf } from "./logic";

const pkg = import.meta.glob<{ purrhaps: { maxTries: number } }>("../package.json", { eager: true, import: "default" });
const MAX_TRIES = Object.values(pkg)[0]!.purrhaps.maxTries;
const PLAYERS = 400;

/** Partners of each clue, most familiar first. Keyed by answer, then clue. */
const LEXICON: Record<string, Record<string, string[]>> = {
  // Queued daily
  fire: {
    cease: ["fire", "less", "desist"],
    brand: ["name", "new", "fire", "loyalty", "iron", "mark"],
    fly: ["butter", "dragon", "house", "fire", "wheel", "paper", "swatter", "catcher", "over", "fish", "weight", "trap", "horse"],
    camp: ["fire", "ground", "site", "bed", "boot", "base", "summer", "day", "out"],
  },
  coat: {
    rain: ["bow", "coat", "drop", "fall", "forest", "storm", "water", "check", "boot", "dance", "cloud", "acid"],
    sugar: ["cane", "coat", "rush", "daddy", "free", "beet", "cube", "bowl", "plum", "brown", "high"],
    waist: ["coat", "band", "line", "high", "belt"],
    trench: ["coat", "warfare", "foot", "mouth"],
  },
  room: {
    leg: ["end", "work", "warmer", "room", "rest", "bone", "day", "cramp", "up", "iron"],
    ball: ["foot", "basket", "base", "snow", "eye", "meat", "game", "park", "room", "point", "fire", "boy", "gown", "pin", "hand"],
    back: ["pack", "bone", "ground", "yard", "fire", "up", "stage", "hand", "door", "seat", "ache", "track", "log", "rest", "room"],
    elbow: ["room", "grease", "pad", "joint"],
  },
  // Loose knot
  fish: {
    cat: ["walk", "nap", "food", "fish", "fight", "call", "tom", "wild", "bob", "copy", "alley", "nip", "flap"],
    gold: ["fish", "mine", "medal", "rush", "smith", "bar", "coin", "digger", "finger", "dust", "leaf"],
    sword: ["fight", "fish", "play", "smith", "broad"],
    jelly: ["bean", "fish", "roll", "royal", "belly"],
  },
  light: {
    flash: ["light", "back", "card", "point", "drive", "flood", "mob", "news", "bang", "forward"],
    spot: ["light", "check", "less", "hot", "blind", "sun", "beauty", "parking", "weather", "soft"],
    moon: ["light", "walk", "shine", "beam", "full", "honey", "stone", "half", "blue", "new", "shot"],
    house: ["hold", "work", "boat", "plant", "light", "fly", "green", "ware", "warming", "guest", "dog", "keeper", "party", "tree", "full"],
  },
  paper: {
    sand: ["castle", "box", "paper", "stone", "bag", "storm", "quick", "bank", "dune", "pit", "bar", "dollar", "board"],
    wall: ["paper", "fire", "flower", "stone", "dry", "sea", "pay", "brick", "street", "great", "board", "ball"],
    weight: ["light", "heavy", "over", "dead", "body", "feather", "paper", "counter", "under", "middle", "welter", "net"],
    news: ["paper", "letter", "room", "cast", "flash", "anchor", "feed", "stand", "reel", "agent", "fake", "good"],
  },
  // Double knot
  table: {
    time: ["line", "zone", "out", "table", "frame", "machine", "bomb", "keeper", "piece", "lapse", "over", "travel", "night", "half"],
    coffee: ["shop", "cup", "table", "bean", "break", "maker", "mug", "pot", "house", "cake", "black", "iced"],
    turn: ["over", "around", "table", "off", "key", "coat", "out", "pike", "stile", "back", "down", "signal"],
    tennis: ["court", "ball", "table", "racket", "lawn", "elbow", "player", "shoes", "match"],
  },
  ship: {
    friend: ["boy", "girl", "best", "ship", "zone", "request", "pen", "school", "fair"],
    war: ["time", "fare", "zone", "lord", "ship", "head", "path", "paint", "crime", "star", "cold", "world", "craft"],
    space: ["ship", "craft", "bar", "suit", "station", "age", "out", "man", "time", "outer", "parking", "head"],
    wreck: ["ship", "train", "car", "age"],
  },
  stone: {
    mile: ["stone", "age", "post", "marker", "square", "high", "extra"],
    corner: ["shop", "stone", "kick", "store", "back", "office", "street", "blind", "cut"],
    lime: ["light", "stone", "juice", "green", "key", "wedge", "scale", "soda"],
    kidney: ["bean", "stone", "pie", "failure", "transplant"],
  },
  // Tangled yarn
  horse: {
    dark: ["chocolate", "matter", "side", "room", "night", "ages", "web", "horse", "knight", "star", "mode"],
    power: ["point", "plant", "house", "nap", "outage", "line", "super", "will", "horse", "man", "fire", "brain", "flower", "over", "ball"],
    sea: ["food", "side", "shell", "weed", "gull", "horse", "lion", "level", "salt", "star", "sick", "breeze", "bed", "over"],
    shoe: ["lace", "box", "horse", "snow", "string", "horn", "tree", "shop", "polish", "over"],
  },
  worm: {
    book: ["case", "shelf", "mark", "store", "worm", "end", "keeper", "club", "note", "text", "face", "cook", "let"],
    ear: ["ring", "phone", "plug", "drum", "lobe", "wax", "mark", "shot", "worm", "ache", "muff", "bud"],
    tape: ["measure", "recorder", "duct", "red", "masking", "worm", "deck", "scotch", "video"],
    silk: ["worm", "road", "screen", "scarf", "tie"],
  },
  string: {
    heart: ["break", "beat", "burn", "attack", "land", "felt", "ache", "warming", "string", "throb", "sweet"],
    draw: ["back", "bridge", "string", "er"],
    bow: ["tie", "rain", "el", "string", "legged", "man", "line"],
    ham: ["burger", "let", "string", "mer", "ster", "sandwich"],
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
const daily = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const DAILY: Level[] = Object.values(daily).flatMap((d) =>
  d.puzzles.filter((p) => p.game === "common-thread").map((p) => ({ name: "Queued daily", puzzle: parsePuzzle(p.puzzle) })),
);
const PLAYTEST: Level[] = Object.values(file).flatMap((f) => f.levels.map((l) => ({ name: l.name, puzzle: parsePuzzle(l.puzzle) })));
const LEVELS = [...PLAYTEST, ...DAILY];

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

type Bot = (round: Round, play: RoundPlay, m: Mind, r: Rand) => string;

function shownClues(round: Round, play: RoundPlay, useHints: boolean) {
  const misses = play.guesses.length; // every earlier guess in this round was a miss, or the round would be over
  const h = hints(round, useHints ? misses : 0);
  return { clues: h.clues.map(normalize), length: useHints ? h.length : null, first: useHints ? h.first?.toLowerCase() ?? null : null };
}

/**
 * Think of partners of the shown clues, keep what the hints allow, guess the word that fits the most clues.
 * Players weigh only a few ideas per clue at first and dig deeper after each miss.
 */
function threadGuess(round: Round, play: RoundPlay, m: Mind, useHints: boolean, lex: Record<string, string[]>): string {
  const { clues, length, first } = shownClues(round, play, useHints);
  const tried = new Set(play.guesses.map(normalize));
  const allowed = (w: string) => !tried.has(w) && (length === null || w.length === length) && (first === null || w.startsWith(first));
  const ideas = (budget: number) => [...new Set(clues.flatMap((c) => (m.recalled[c] ?? []).slice(0, budget)))].filter(allowed);
  let pool = ideas(m.ideas + 2 * play.guesses.length);
  if (pool.length === 0) pool = ideas(Infinity);
  // With the length and first letter in hand, a player can search past free recall.
  if (pool.length === 0 && first !== null) pool = [...new Set(clues.flatMap((c) => lex[c] ?? []))].filter(allowed);
  if (pool.length === 0) return "pass";
  const fit = (w: string) => clues.filter((c) => m.knows(c, w)).length;
  const fam = (w: string) => Math.min(...clues.map((c) => (m.knows(c, w) ? m.rank(c, w) : 99)));
  return pool.sort((a, b) => fit(b) - fit(a) || fam(a) - fam(b))[0]!;
}

const lexOf = (round: Round) => LEXICON[normalize(round.answer)]!;

const bots: Record<string, { skill: Skill; bot: Bot }> = {
  /** Any word from the game's whole vocabulary. */
  random: { skill: TYPICAL, bot: (_round, play, _m, r) => {
    const tried = new Set(play.guesses);
    const left = VOCAB.filter((w) => !tried.has(w));
    return left[Math.floor(r() * left.length)]!;
  } },
  /** The first word one clue brings to mind, one clue at a time; never checks the others or reads hints. */
  naive: { skill: TYPICAL, bot: (round, play, m) => {
    const tried = new Set(play.guesses);
    const order = hints(round, play.guesses.length).clues.map(normalize);
    for (let i = play.guesses.length; i < play.guesses.length + 40; i++) {
      const clue = order[i % order.length]!;
      const w = m.recalled[clue]?.find((x) => !tried.has(x));
      if (w) return w;
    }
    return "pass";
  } },
  /** Looks for a common thread, but ignores the hints: never reads the fourth clue, the length or the first letter. */
  skipper: { skill: TYPICAL, bot: (round, play, m) => threadGuess(round, play, m, false, lexOf(round)) },
  /** A typical player: common thread across the shown clues, plus every hint. */
  typical: { skill: TYPICAL, bot: (round, play, m) => threadGuess(round, play, m, true, lexOf(round)) },
  /** Knows every association in the lexicon and uses every hint. */
  strong: { skill: EXPERT, bot: (round, play, m) => threadGuess(round, play, m, true, lexOf(round)) },
};

const tierOf = (won: boolean, score: number) =>
  !won ? "missed" : score === 100 ? "purrfect" : score >= 80 ? "great" : score >= 60 ? "good" : "cleared";

function simulate(level: Level, name: keyof typeof bots, seed: number, maxTries = MAX_TRIES) {
  const { skill, bot } = bots[name]!;
  const r = rng(seed);
  const runs = Array.from({ length: name === "strong" ? 1 : name === "random" ? PLAYERS * 5 : PLAYERS }, () => {
    const minds = level.puzzle.rounds.map((round) => mind(lexOf(round), skill, r));
    const state: State = { guesses: [] };
    while (statusOf(state, level.puzzle, maxTries) === "playing") {
      const played = roundsPlayed(state, level.puzzle);
      const play = played.at(-1)!;
      state.guesses.push(bot(play.round, play, minds[played.length - 1]!, r));
    }
    const res = resultOf(state, level.puzzle, maxTries);
    const found = roundsPlayed(state, level.puzzle).filter((x) => x.solved).length;
    return { won: res.outcome === "won", tries: res.tries, score: res.score ?? 0, found };
  });
  const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tierOf(x.won, x.score)] = (tiers[tierOf(x.won, x.score)] ?? 0) + 1;
  const won = runs.filter((x) => x.won);
  return {
    winRate: won.length / runs.length,
    medianTriesWhenWon: won.length ? sorted(won.map((x) => x.tries))[Math.floor(won.length / 2)]! : null,
    meanScore: Math.round(runs.reduce((s, x) => s + x.score, 0) / runs.length),
    meanWordsFound: Math.round((100 * runs.reduce((s, x) => s + x.found, 0)) / runs.length) / 100,
    tiers,
  };
}

// ------------------------------------------------------------- the targets

describe("playtest difficulty", () => {
  it("covers three playtest levels and the queued daily, each word's lexicon fitting only its answer", () => {
    expect(PLAYTEST).toHaveLength(3);
    expect(DAILY.length).toBeGreaterThan(0);
    for (const round of LEVELS.flatMap((l) => l.puzzle.rounds)) {
      const lex = LEXICON[normalize(round.answer)];
      expect(lex, round.answer).toBeDefined();
      expect(Object.keys(lex!)).toEqual(round.clues.map(normalize));
      const fitsAll = VOCAB.filter((w) => round.clues.every((c) => lex![normalize(c)]!.includes(w)));
      expect(fitsAll).toEqual([normalize(round.answer)]);
    }
  });

  const label = (l: Level) => `${l.name} (${l.puzzle.rounds.map((r) => r.answer).join(", ")})`;

  // How the typical player fares at each try budget, which is how maxTries was chosen.
  console.log("\nTypical player by try budget (win rate / mean score)");
  console.table(
    Object.fromEntries(
      LEVELS.map((level, i) => [
        label(level),
        Object.fromEntries(
          [6, 7, 8, 9, 10].map((max) => {
            const s = simulate(level, "typical", 400 + i, max);
            return [`${max} tries`, `${Math.round(s.winRate * 100)}% / ${s.meanScore}`];
          }),
        ),
      ]),
    ),
  );

  const table = LEVELS.map((level, i) => ({
    level,
    random: simulate(level, "random", 100 + i),
    naive: simulate(level, "naive", 200 + i),
    skipper: simulate(level, "skipper", 300 + i),
    typical: simulate(level, "typical", 400 + i),
    strong: simulate(level, "strong", 500 + i),
  }));
  for (const row of table) {
    console.log(`\n${label(row.level)} at ${MAX_TRIES} tries`);
    console.table(
      Object.fromEntries(
        (["random", "naive", "skipper", "typical", "strong"] as const).map((k) => {
          const s = row[k];
          return [k, { winRate: s.winRate, medianTriesWhenWon: s.medianTriesWhenWon, meanScore: s.meanScore, words: s.meanWordsFound, ...s.tiers }];
        }),
      ),
    );
  }

  it.each(table)("$level.name: random play rarely wins", ({ random }) => expect(random.winRate).toBeLessThanOrEqual(0.05));
  it.each(table)("$level.name: a strong player wins with tries to spare", ({ strong }) => {
    expect(strong.winRate).toBe(1);
    expect(MAX_TRIES - strong.medianTriesWhenWon!).toBeGreaterThanOrEqual(2);
  });
  it.each(table)("$level.name: a typical player usually gets there (fair)", ({ typical }) => expect(typical.winRate).toBeGreaterThanOrEqual(0.85));
  it.each(table)("$level.name: the common thread is necessary (one clue at a time does far worse)", ({ naive, strong }) => {
    expect(strong.winRate - naive.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("one-clue-at-a-time guessing often fails, except on the approachable level", () => {
    for (const row of table.slice(1)) expect(row.naive.winRate, row.level.name).toBeLessThanOrEqual(0.4);
  });
  it("the hints never hurt, and clearly help on the hard level and the daily", () => {
    for (const { skipper, typical } of table) expect(typical.winRate).toBeGreaterThanOrEqual(skipper.winRate);
    for (const { skipper, typical } of [table[2]!, table[3]!]) expect(typical.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.1);
  });
  it("playtest levels get harder in order, and typical results spread over at least three tiers", () => {
    const means = table.slice(0, 3).map((row) => row.typical.meanScore);
    expect(means).toEqual([...means].sort((a, b) => b - a));
    expect(new Set(means).size).toBe(3);
    expect(new Set(table.flatMap((row) => Object.keys(row.typical.tiers))).size).toBeGreaterThanOrEqual(3);
  });
});
