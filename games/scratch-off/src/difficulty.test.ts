/**
 * Difficulty simulation (see the purrhaps-game-generation skill, depth-and-difficulty).
 *
 * Scratch Off is content-bound: what a bar is worth depends on what the player
 * knows. So the bots share an explicit knowledge model of today's puzzle: a
 * pool of species a player might consider, weighted by how familiar they are,
 * tagged with what an average adult believes about them. Each bar's word
 * filters that pool. The bots play the real rules from logic.ts.
 */
import { describe, expect, it } from "vitest";
import pkg from "../package.json";
import {
  type Action,
  type Board,
  checkPounce,
  checkScratch,
  livesLeft,
  parsePuzzle,
  pounces,
  resultOf,
  scratchedBlanks,
  type State,
  statusOf,
} from "./logic";

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles.filter((p) => p.game === "scratch-off"));
/** The first scheduled Scratch Off puzzle. */
const day = scheduled[0]!;

const MAX_TRIES = pkg.purrhaps.maxTries;
const RUNS = 600;
const board = parsePuzzle(day.puzzle) as Board;

/** What a bar's word tells a player: the answer's value for one attribute. */
type Attr = "habitat" | "repro" | "kind" | "dir" | "region" | "sub" | "latin" | "kin" | "group";

/**
 * What each hidden word tells a player: the answer's value for one attribute.
 * `null` means it tells that player nothing: words the grammar gives away
 * ("the ▮ record") and, for most people, the Latin names and "monotremes".
 * Every blank in today's text must be listed here.
 */
const WORDS: Record<string, { casual: Attr | null; expert: Attr | null }> = {
  semiaquatic: { casual: "habitat", expert: "habitat" },
  "egg-laying": { casual: "repro", expert: "repro" },
  mammal: { casual: "kind", expert: "kind" },
  mammals: { casual: "kind", expert: "kind" },
  eastern: { casual: "dir", expert: "dir" },
  Australia: { casual: "region", expert: "region" },
  Tasmania: { casual: "sub", expert: "sub" },
  Ornithorhynchidae: { casual: null, expert: "latin" },
  Ornithorhynchus: { casual: null, expert: "latin" },
  echidna: { casual: "kin", expert: "group" },
  monotremes: { casual: null, expert: "group" },
  "lay eggs instead of giving birth to live young": { casual: "repro", expert: "repro" },
};
const DUDS = ["referred", "endemic", "sole", "living", "family", "genus", "number", "related", "species", "fossil", "record", "extant"];
for (const w of DUDS) WORDS[w] = { casual: null, expert: null };
const BARS = board.blanks.map((word) => ({ word, ...(WORDS[word] ?? { casual: null, expert: null }) }));

type Candidate = { name: string; weight: number } & Record<Exclude<Attr, "latin" | "group">, string>;

/**
 * Things that fit the visible skeleton ("a ▮, ▮ ▮ endemic to ▮ ▮, including ▮ … the
 * sole living representative of the family ▮ …"), weighted by familiarity, with
 * what an average adult believes about each. `kin` is what "the four species of
 * ▮" would name for it; a casual player links echidnas with small Australian mammals.
 */
const row = (name: string, weight: number, habitat: string, repro: string, kind: string, region: string, sub: string, dir: string, kin: string): Candidate =>
  ({ name, weight, habitat, repro, kind, region, sub, dir, kin });
const POOL: Candidate[] = [
  row("platypus", 6, "semi", "eggs", "mammal", "australia", "tasmania", "eastern", "echidna"),
  row("koala", 9, "trees", "live", "mammal", "australia", "queensland", "eastern", "koala"),
  row("kangaroo", 10, "land", "live", "mammal", "australia", "tasmania", "eastern", "wallaby"),
  row("wombat", 5, "land", "live", "mammal", "australia", "tasmania", "eastern", "echidna"),
  row("Tasmanian devil", 6, "land", "live", "mammal", "australia", "tasmania", "none", "echidna"),
  row("echidna", 4, "land", "live", "mammal", "australia", "tasmania", "eastern", "self"),
  row("numbat", 2, "land", "live", "mammal", "australia", "wa", "western", "echidna"),
  row("quokka", 4, "land", "live", "mammal", "australia", "rottnest", "western", "wallaby"),
  row("sugar glider", 3, "trees", "live", "mammal", "australia", "tasmania", "eastern", "possum"),
  row("dingo", 5, "land", "live", "mammal", "australia", "mainland", "none", "dog"),
  row("dugong", 4, "sea", "live", "mammal", "australia", "none", "northern", "manatee"),
  row("emu", 6, "land", "eggs", "bird", "australia", "mainland", "eastern", "cassowary"),
  row("cassowary", 4, "land", "eggs", "bird", "australia", "queensland", "northern", "emu"),
  row("kookaburra", 4, "trees", "eggs", "bird", "australia", "mainland", "eastern", "kingfisher"),
  row("lyrebird", 2, "land", "eggs", "bird", "australia", "victoria", "southeastern", "scrubbird"),
  row("little penguin", 3, "semi", "eggs", "bird", "australia", "tasmania", "southern", "penguin"),
  row("saltwater crocodile", 5, "semi", "eggs", "reptile", "australia", "none", "northern", "crocodile"),
  row("otter", 7, "semi", "live", "mammal", "world", "none", "none", "weasel"),
  row("beaver", 6, "semi", "live", "mammal", "americas", "canada", "northern", "beaver"),
  row("capybara", 6, "semi", "live", "mammal", "americas", "amazon", "none", "guinea pig"),
  row("hippopotamus", 7, "semi", "live", "mammal", "africa", "sahel", "none", "whale"),
  row("water vole", 2, "semi", "live", "mammal", "europe", "britain", "none", "vole"),
  row("red panda", 6, "trees", "live", "mammal", "asia", "himalayas", "eastern", "raccoon"),
  row("aardvark", 5, "land", "live", "mammal", "africa", "savanna", "none", "elephant"),
  row("pronghorn", 3, "land", "live", "mammal", "americas", "plains", "western", "deer"),
  row("giant panda", 9, "land", "live", "mammal", "asia", "sichuan", "central", "bear"),
  row("okapi", 4, "land", "live", "mammal", "africa", "congo", "central", "giraffe"),
  row("pangolin", 5, "land", "live", "mammal", "africa", "none", "none", "anteater"),
  row("sloth", 6, "trees", "live", "mammal", "americas", "amazon", "central", "anteater"),
  row("manatee", 5, "sea", "live", "mammal", "americas", "florida", "none", "dugong"),
  row("kiwi", 6, "land", "eggs", "bird", "nz", "none", "none", "emu"),
  row("tuatara", 2, "land", "eggs", "reptile", "nz", "none", "none", "lizard"),
  row("hoatzin", 1, "trees", "eggs", "bird", "americas", "amazon", "none", "cuckoo"),
  row("axolotl", 6, "water", "eggs", "amphibian", "americas", "mexico", "central", "salamander"),
  row("duck", 4, "semi", "eggs", "bird", "world", "none", "none", "goose"),
  row("komodo dragon", 6, "land", "eggs", "reptile", "asia", "indonesia", "eastern", "lizard"),
  row("sea turtle", 6, "sea", "eggs", "reptile", "world", "none", "none", "tortoise"),
  row("ginkgo", 3, "land", "seeds", "plant", "asia", "china", "eastern", "conifer"),
  row("coelacanth", 3, "sea", "live", "fish", "world", "comoros", "western", "lungfish"),
];
const truth = POOL[0]!;

/** Experts also know echidnas lay eggs, read the Latin, and know which families have one living member. */
const MONOTYPIC = new Set(["platypus", "koala", "numbat", "dugong", "red panda", "aardvark", "pronghorn", "tuatara", "hoatzin", "ginkgo"]);
function valueOf(c: Candidate, attr: Attr, knows: Knowledge): string {
  if (attr === "latin") return c.name;
  if (attr === "group") return c.name === "platypus" || c.name === "echidna" ? "monotreme" : c.name;
  if (knows === "expert" && c.name === "echidna" && attr === "repro") return "eggs";
  return c[attr];
}

type Knowledge = "casual" | "expert";

/** Candidates the player still believes in, given what they've seen, most likely first (ties shuffled). */
function beliefs(state: State, knows: Knowledge, r: Rand = () => 0.5) {
  const seen = scratchedBlanks(state).flatMap((b) => {
    const attr = BARS[b]?.[knows];
    return attr ? [attr] : [];
  });
  const tried = new Set(pounces(state).map((g) => g.toLowerCase()));
  // Experts also read the skeleton: a family with one living member, one of five species beside four of another kind.
  const upfront = (c: Candidate) => knows === "casual" || (MONOTYPIC.has(c.name) && valueOf(c, "group", knows) === "monotreme");
  const left = POOL.filter((c) => !tried.has(c.name.toLowerCase()) && upfront(c) && seen.every((a) => valueOf(c, a, knows) === valueOf(truth, a, knows)));
  const total = left.reduce((s, c) => s + c.weight, 0);
  return left
    .map((c) => ({ c, p: c.weight / total, tie: r() }))
    .sort((a, b) => b.p - a.p || a.tie - b.tie)
    .map(({ c, p }) => ({ name: c.name, p, c }));
}

const canScratch = (state: State, b: number) => checkScratch(state, board, MAX_TRIES, b) === "ok";
const openBars = (state: State) => BARS.map((_, b) => b).filter((b) => canScratch(state, b));

/** Expected share of belief left after revealing bar b: the sum of squared value shares (lower is more informative). */
function expectedLeft(state: State, b: number, knows: Knowledge): number {
  const attr = BARS[b]![knows];
  if (!attr) return 1;
  const shares = new Map<string, number>();
  for (const { c, p } of beliefs(state, knows)) shares.set(valueOf(c, attr, knows), (shares.get(valueOf(c, attr, knows)) ?? 0) + p);
  return [...shares.values()].reduce((s, x) => s + x * x, 0);
}

// ---------------------------------------------------------------- harness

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
type Bot = (state: State, r: Rand) => Action;

interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

function play(bot: Bot, r: Rand): Run {
  const state: State = { actions: [] };
  while (statusOf(state, board, MAX_TRIES) === "playing") {
    const move = bot(state, r);
    const ok =
      move.kind === "scratch" ? canScratch(state, move.blank) : checkPounce(state, board, MAX_TRIES, move.guess) === "ok";
    if (!ok) throw new Error(`bot made an illegal move: ${JSON.stringify(move)}`);
    state.actions.push(move);
  }
  const result = resultOf(state, board, MAX_TRIES);
  return { won: result.outcome === "won", tries: result.tries, score: result.score ?? 0, perfect: !!result.perfect };
}

const tierOf = (x: Run) =>
  !x.won ? "missed" : x.perfect || x.score === 100 ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";

function simulate(bot: Bot, seed: number, runs = RUNS) {
  const r = rng(seed);
  const all = Array.from({ length: runs }, () => play(bot, r));
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tiers: Record<string, number> = {};
  for (const x of all) tiers[tierOf(x)] = (tiers[tierOf(x)] ?? 0) + 1;
  return {
    winRate: all.filter((x) => x.won).length / runs,
    medianTries: median(all.map((x) => x.tries)),
    medianScore: median(all.map((x) => x.score)),
    tiers,
  };
}

// ------------------------------------------------------------------- bots

/** Random: any legal move; a guess is any of ~1,000 article titles (the pool plus unrelated ones). */
const UNIVERSE = [...POOL.map((c) => c.name), ...Array.from({ length: 1000 }, (_, i) => `article ${i}`)];
const randomBot: Bot = (state, r) => {
  const bars = openBars(state);
  if (bars.length && r() < 0.5) return { kind: "scratch", blank: bars[Math.floor(r() * bars.length)]! };
  for (;;) {
    const guess = UNIVERSE[Math.floor(r() * UNIVERSE.length)]!;
    if (checkPounce(state, board, MAX_TRIES, guess) === "ok") return { kind: "pounce", guess };
  }
};

/** Naive: scratches bars without thinking about which, pounces the most familiar fit on a hunch. */
const naiveBot: Bot = (state, r) => {
  const top = beliefs(state, "casual", r)[0];
  const bars = openBars(state);
  if (top && (top.p >= 0.3 || !bars.length)) return { kind: "pounce", guess: top.name };
  return { kind: "scratch", blank: bars[Math.floor(r() * bars.length)]! };
};

/** Mechanic-skipper: reasons well but never scratches; pounces the likeliest remaining fit. */
const skipperBot: Bot = (state, r) => ({ kind: "pounce", guess: beliefs(state, "casual", r)[0]?.name ?? "giant panda" });

/** Strong reasoner with average knowledge: scratches the most informative bar, pounces when confident. */
const reasoner =
  (knows: Knowledge): Bot =>
  (state, r) => {
    const now = beliefs(state, knows, r);
    const top = now[0];
    const bars = openBars(state);
    if (top && (top.p >= 0.5 || !bars.length || livesLeft(state, MAX_TRIES) <= 1)) return { kind: "pounce", guess: top.name };
    const best = [...bars].sort((a, b) => expectedLeft(state, a, knows) - expectedLeft(state, b, knows))[0]!;
    return { kind: "scratch", blank: best };
  };
const strongBot = reasoner("casual");
const expertBot = reasoner("expert");

// ------------------------------------------------------------- the targets

describe("difficulty of today's Scratch Off", () => {
  const random = simulate(randomBot, 11);
  const naive = simulate(naiveBot, 12);
  const skipper = simulate(skipperBot, 13);
  const strong = simulate(strongBot, 14);
  const expert = simulate(expertBot, 15);
  console.table({ random, naive, skipper, strong, expert });

  it("the knowledge model matches the puzzle", () => {
    expect(board.blanks.filter((w) => !(w in WORDS))).toEqual([]);
    expect(POOL.filter((c) => statusOf({ actions: [{ kind: "pounce", guess: c.name }] }, board, MAX_TRIES) === "won")).toHaveLength(1);
  });
  it("random play rarely wins", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.05);
  });
  it("scratching without choosing stickers often fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
    expect(naive.medianScore).toBeLessThan(60);
  });
  it("the core mechanic is necessary (skipping it is clearly worse)", () => {
    expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("a strong reasoner with average knowledge wins with paws to spare, without a purrfect", () => {
    expect(strong.winRate).toBe(1);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.tiers.purrfect ?? 0).toBe(0);
  });
  it("only expert deduction from the visible skeleton reaches a purrfect", () => {
    expect(expert.tiers.purrfect).toBe(RUNS);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, strong, expert].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
