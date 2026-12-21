/**
 * Difficulty simulation for the level library (content/levels/common-thread.json) and the queued daily.
 *
 * Common Thread is content-bound: how hard a puzzle is depends on how readily
 * each clue brings the answer to mind. So each level carries a hand-ranked
 * association lexicon, most familiar partner first, including the decoys a
 * player is likely to try. Simulated players recall partners with a probability
 * that falls with rank, recognise a fit more easily than they recall it, and
 * play the real rules from logic.ts. Numbers are recorded in LEVELS.md.
 */
import { describe, expect, it } from "vitest";
import { parsePuzzle } from "./content";
import { hints, normalize, type Puzzle, resultOf, type Round, type RoundPlay, roundsPlayed, type State, statusOf, triesPerWord } from "./logic";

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
  // Queued daily with links by meaning (0.7.0)
  bank: {
    food: ["chain", "court", "truck", "poisoning", "drive", "fight", "bank", "fast", "pyramid", "coma", "processor"],
    blood: ["type", "pressure", "test", "drive", "vessel", "cell", "donor", "bank", "orange", "moon", "bath"],
    vault: ["bank", "safe", "pole", "gold", "money", "door", "key", "jump", "tomb"],
    piggy: ["bank", "back", "tail", "pink", "snout", "oink"],
  },
  moon: {
    honey: ["bee", "comb", "pot", "moon", "jar", "suckle", "dew", "sweet", "bear", "bun"],
    blue: ["sky", "berry", "bird", "jeans", "whale", "moon", "cheese", "ocean", "print", "tooth", "sea"],
    crater: ["moon", "volcano", "lake", "meteor", "hole", "impact", "mars"],
    tide: ["moon", "sea", "wave", "pool", "high", "low", "ocean", "beach", "surf", "water"],
  },
  crown: {
    tooth: ["brush", "paste", "ache", "fairy", "pick", "decay", "crown", "enamel", "gap", "filling"],
    jewel: ["box", "thief", "ring", "gem", "necklace", "crown", "diamond", "heist"],
    thorns: ["rose", "bush", "crown", "cactus", "prick", "briar", "bramble"],
    king: ["queen", "crown", "throne", "kong", "dom", "size", "pin", "castle", "royal", "lion", "arthur"],
  },
  // Loose knot
  ball: {
    foot: ["ball", "print", "step", "note", "path", "wear", "work", "hold", "bridge", "stool", "man", "locker"],
    basket: ["ball", "case", "weave", "picnic", "laundry", "gift", "fruit", "shopping"],
    snow: ["man", "ball", "flake", "storm", "board", "fall", "plow", "drift", "angel", "globe", "shoe", "white"],
    eye: ["brow", "lash", "ball", "sight", "lid", "shadow", "witness", "liner", "glass", "drop", "contact", "sore"],
  },
  book: {
    note: ["book", "pad", "worthy", "paper", "card", "foot", "sticky", "love", "key", "sick", "bank"],
    cook: ["book", "out", "ware", "top", "off", "pot", "chief", "house", "pressure"],
    text: ["message", "book", "box", "file", "editor", "plain", "sub"],
    scrap: ["book", "yard", "metal", "paper", "heap", "iron", "dealer"],
  },
  water: {
    fall: ["out", "down", "rain", "water", "snow", "land", "night", "short", "free", "pit", "guy", "back", "foot"],
    melon: ["water", "musk", "honey", "ball", "seed", "head", "bitter"],
    proof: ["water", "fire", "bullet", "fool", "sound", "child", "read", "shatter", "rust", "rain"],
    salt: ["pepper", "shaker", "water", "sea", "rock", "table", "mine", "marsh", "lick", "flat", "bath"],
  },
  // Double knot
  box: {
    shoe: ["lace", "horn", "box", "shop", "polish", "string", "tree", "store", "maker", "snow", "horse", "bag"],
    mail: ["man", "box", "bag", "order", "room", "chain", "black", "junk", "carrier", "slot"],
    tool: ["box", "kit", "shed", "belt", "bar", "bag", "chest", "power", "set", "tip"],
    juke: ["box", "joint"],
  },
  mark: {
    land: ["lord", "slide", "scape", "mark", "fill", "line", "lady", "locked", "mine", "main", "waste", "fall", "home", "wonder", "border"],
    bench: ["press", "mark", "warmer", "seat", "park", "test", "top", "work"],
    birth: ["day", "place", "mark", "rate", "stone", "right", "control", "certificate", "date"],
    question: ["mark", "time", "master", "answer", "trick", "leading"],
  },
  spot: {
    hot: ["dog", "tub", "sauce", "air", "spot", "cake", "line", "shot", "head", "pot", "rod", "seat", "wire", "plate"],
    sun: ["flower", "set", "shine", "rise", "glasses", "burn", "screen", "light", "spot", "day", "dial", "dog", "beam", "tan", "block"],
    soft: ["ware", "ball", "drink", "serve", "spot", "light", "touch", "cover", "shell", "boiled"],
    blind: ["spot", "fold", "date", "side", "man"],
  },
  // Tangled yarn
  cap: {
    night: ["mare", "time", "club", "fall", "gown", "light", "shift", "life", "wear", "owl", "stand", "cap", "shade", "watch", "school", "cream"],
    ice: ["cream", "cube", "berg", "skating", "age", "land", "box", "rink", "pick", "breaker", "tea", "cap", "storm", "pack", "hockey", "cold"],
    swim: ["suit", "team", "meet", "wear", "cap", "trunks", "lane", "club", "goggles"],
    knee: ["pad", "cap", "jerk", "deep", "high", "brace", "socks", "bone", "length"],
  },
  pipe: {
    bag: ["pack", "hand", "sand", "tea", "sleeping", "golf", "shopping", "pipe", "lady", "man", "punch", "grab"],
    dream: ["day", "land", "catcher", "team", "boat", "job", "pipe", "world", "house", "wedding", "fever"],
    tail: ["gate", "light", "bone", "spin", "wind", "pony", "coat", "pipe", "feather", "fish"],
    drain: ["pipe", "board", "cover", "plug", "brain", "trap", "storm"],
  },
  print: {
    blue: ["berry", "bird", "jay", "cheese", "print", "tooth", "grass", "moon", "whale", "collar", "ribbon", "sky", "navy", "green", "black"],
    fine: ["art", "line", "dining", "tune", "print", "tooth", "wine", "grain"],
    screen: ["shot", "play", "saver", "writer", "door", "test", "print", "time", "name", "star"],
    finger: ["print", "nail", "tip", "food", "paint", "board", "snap"],
  },
};

/**
 * Sim data for days still private: the content repo's sim/common-thread.json (content/sim/ here), merged
 * into the tables above. It keeps future answers out of this public file. Absent, it adds nothing.
 */
const PRIVATE = Object.values(
  import.meta.glob<{ lexicon?: Record<string, Record<string, string[]>> }>("../../../content/sim/common-thread.json", { eager: true, import: "default" }),
)[0];
Object.assign(LEXICON, PRIVATE?.lexicon);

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
const file = import.meta.glob<{ game: string; levels: { id: string; name: string; puzzle: unknown }[] }>("../../../content/levels/common-thread.json", {
  eager: true,
  import: "default",
});
const daily = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const DAILY: Level[] = Object.values(daily).flatMap((d) =>
  d.puzzles.filter((p) => p.game === "common-thread").map((p) => ({ name: "Queued daily", puzzle: parsePuzzle(p.puzzle) })),
);
const LIBRARY: Level[] = Object.values(file).flatMap((f) => f.levels.map((l) => ({ name: `${l.id} ${l.name}`, puzzle: parsePuzzle(l.puzzle) })));
const LEVELS = [...LIBRARY, ...DAILY];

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
      const played = roundsPlayed(state, level.puzzle, maxTries);
      const play = played.at(-1)!;
      state.guesses.push(bot(play.round, play, minds[played.length - 1]!, r));
    }
    const res = resultOf(state, level.puzzle, maxTries);
    const found = roundsPlayed(state, level.puzzle, maxTries).filter((x) => x.solved).length;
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

describe("level difficulty", () => {
  it("covers the three levels and the queued daily, each word's lexicon fitting only its answer", () => {
    expect(LIBRARY).toHaveLength(3);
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

  // How the typical player fares with each number of tries per word, which is how maxTries (3 x tries per word) was chosen.
  console.log("\nTypical player by tries per word (win rate / mean score / words found)");
  console.table(
    Object.fromEntries(
      LEVELS.map((level, i) => [
        label(level),
        Object.fromEntries(
          [3, 4, 5].map((perWord) => {
            const s = simulate(level, "typical", 400 + i, perWord * level.puzzle.rounds.length);
            return [`${perWord} per word`, `${Math.round(s.winRate * 100)}% / ${s.meanScore} / ${s.meanWordsFound}`];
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
    console.log(`\n${label(row.level)} at ${triesPerWord(MAX_TRIES)} tries per word`);
    console.table(
      Object.fromEntries(
        (["random", "naive", "skipper", "typical", "strong"] as const).map((k) => {
          const s = row[k];
          return [k, { winRate: s.winRate, medianTriesWhenWon: s.medianTriesWhenWon, meanScore: s.meanScore, words: s.meanWordsFound, ...s.tiers }];
        }),
      ),
    );
  }

  // Every player reaches all three words now, so most bots "win"; the averaged score is what tells them apart.
  it.each(table)("$level.name: random play rarely wins or scores", ({ random }) => {
    expect(random.winRate).toBeLessThanOrEqual(0.05);
    expect(random.meanScore).toBeLessThanOrEqual(10);
  });
  it.each(table)("$level.name: a strong player gets every word, mostly first time, with tries to spare", ({ strong }) => {
    // Two clues can fit more than one word, so even an expert sometimes needs the third.
    expect(strong.winRate).toBe(1);
    expect(strong.meanScore).toBeGreaterThanOrEqual(85);
    expect(triesPerWord(MAX_TRIES) - 1).toBeGreaterThanOrEqual(2);
  });
  it.each(table)("$level.name: a typical player usually gets there (fair)", ({ typical }) => expect(typical.winRate).toBeGreaterThanOrEqual(0.85));
  it("the common thread is necessary: one clue at a time scores Cleared at best and far below a solver, except on the approachable level", () => {
    for (const { level, naive, strong } of table.slice(1)) {
      expect(naive.meanScore, level.name).toBeLessThan(60);
      expect(strong.meanScore - naive.meanScore, level.name).toBeGreaterThanOrEqual(25);
    }
  });
  it("the hints never hurt, and save words on the hard level and the daily", () => {
    for (const { skipper, typical } of table) expect(typical.meanScore).toBeGreaterThanOrEqual(skipper.meanScore);
    for (const { level, skipper, typical } of [table[2]!, table[3]!]) {
      expect(typical.meanWordsFound - skipper.meanWordsFound, level.name).toBeGreaterThanOrEqual(0.2);
    }
  });
  it("levels get harder in order (easiest first), and typical results spread over at least three tiers", () => {
    const means = table.slice(0, 3).map((row) => row.typical.meanScore);
    expect(means).toEqual([...means].sort((a, b) => b - a));
    expect(new Set(means).size).toBe(3);
    expect(new Set(table.flatMap((row) => Object.keys(row.typical.tiers))).size).toBeGreaterThanOrEqual(3);
  });
});
