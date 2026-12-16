/**
 * Build a Cat Scan puzzle from the Wikidata snapshot in data/wikidata.json.
 *
 *   pnpm exec tsx games/cat-scan/scripts/make-puzzle.ts [--seed N] [--steps N] [--restarts N] [--par N]
 *     [--profile approachable|typical|hard] [--avoid a.json,b.json] [--pool N] [--out file.json]
 *
 * `--profile` sets how a careful-but-unplanned player should land (see PROFILES).
 * `--avoid` leaves out every film on the boards in those files (a puzzle file,
 * a daily file with `puzzles`, or a playtest file with `levels`), so new boards
 * are fresh; with `--reuse-cost X` those films may come back at a cost of X
 * each, but never as the hidden film. Playtest levels and their commands are in PLAYTEST.md.
 *
 * Today's board was found with --seed 84 --steps 25000 --restarts 3 --par 4. The
 * search is a heuristic and tiny floating-point differences change its path, so
 * a rerun after code changes can land on a different board; src/difficulty.test.ts
 * checks the scheduled one directly.
 *
 * It derives yes/no facts for every film, drops films whose facts are
 * ambiguous or known to be incomplete on Wikidata, then searches for a board of
 * 16 films, a set of questions and a hidden film such that:
 *
 * - every film can be cornered, and par (the minimax number of scans) is small;
 * - no lucky shortcut exists: no set of fewer than `par` questions singles out
 *   the hidden film, so par is also the best anyone can do on the day;
 * - the obvious play (always take the most even split) often misses par, so a
 *   Purrfect needs real planning.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BOARD_SIZE, Board, type Card, type Fact, isValidPuzzle, popcount, type Puzzle, type Question } from "../src/logic";
import { bots, distribution, winRate } from "../src/sim";

const here = dirname(fileURLToPath(import.meta.url));
const FULL = (1 << BOARD_SIZE) - 1;
const RUNTIME_MARGIN = 3;

interface RawFilm {
  qid: string;
  label: string;
  sitelinks: number;
  dates: string[];
  minutes: number[];
  awards: { qid: string; label: string }[];
  genres: string[];
  instanceOf: string[];
  languages: string[];
  colors: string[];
  directors: string[];
}

/** Films left out, and why. Wikidata is CC0 but not complete; we skip rather than override. */
const EXCLUDE: Record<string, string> = {
  Q134430: "Snow White: only an honorary Oscar",
  Q171048: "Toy Story: only a Special Achievement Oscar",
  Q943192: "Fantasia: only honorary Oscars; part live action",
  Q213053: "Superman: only a Special Achievement Oscar",
  Q59534: "Planet of the Apes: only an honorary Oscar",
  Q208696: "Tarzan: Wikidata is missing its Best Original Song win",
  Q23780734: "Black Panther: Wikidata is missing its three Oscar wins",
  Q110138: "Top Gun: Wikidata is missing its Best Original Song win",
  Q55436290: "Barbie: Wikidata is missing its Best Original Song win",
  Q193695: "The Wizard of Oz: sepia and colour",
  Q202211: "Gandhi: listed as both colour and black-and-white",
  Q108839994: "Oppenheimer: colour and black-and-white",
  Q860461: "Godzilla (1954): odd language list",
  Q151895: "Nosferatu: silent, no language",
  Q151599: "Metropolis: silent",
  Q3604746: "Avatar: The Way of Water: too close to Avatar",
  Q184768: "The Godfather Part II: too close to The Godfather",
  Q113877606: "Inside Out 2: sequel",
  Q24797403: "Wicked: Wikidata is missing its two Oscar wins",
  Q55934795: "Rocketman: Wikidata is missing its Best Original Song win",
};

/** Short board titles. Anything longer than 22 characters needs one or is skipped. */
const SHORT: Record<string, string> = {
  Q17738: "Star Wars",
  Q11621: "E.T.",
  Q165512: "101 Dalmatians",
  Q273978: "Crouching Tiger",
  Q83808444: "Everything Everywhere",
  Q133654: "Silence of the Lambs",
  Q174284: "Raiders of the Lost Ark",
  Q103474: "2001: A Space Odyssey",
};

const ANIMATED = new Set(["animated film", "anime film", "computer-animated film", "traditionally animated film", "animated feature film"]);
const ENGLISH = new Set(["English", "American English", "British English"]);

interface Film {
  card: Card;
  fame: number;
  minutesAll: number[];
}

function derive(raw: RawFilm): Film | string {
  if (EXCLUDE[raw.qid]) return EXCLUDE[raw.qid]!;
  const name = SHORT[raw.qid] ?? raw.label;
  if (name.length > 22) return `${raw.label}: title too long for the board`;
  const years = raw.dates.map((d) => Number(d.slice(0, 4))).filter(Number.isFinite);
  if (!years.length || !raw.minutes.length || !raw.languages.length || !raw.colors.length || !raw.directors.length) {
    return `${raw.label}: missing facts`;
  }
  const kinds = [...raw.genres, ...raw.instanceOf];
  if (kinds.includes("live-action/animated film")) return `${raw.label}: part animated`;
  const colors = new Set(raw.colors);
  if (colors.size !== 1) return `${raw.label}: mixed colour`;
  const facts: Record<string, Fact> = {
    year: Math.min(...years),
    minutes: Math.min(...raw.minutes),
    bestPicture: raw.awards.some((a) => a.qid === "Q102427"),
    oscar: raw.awards.some((a) => a.label.startsWith("Academy Award for")),
    animated: kinds.some((k) => ANIMATED.has(k)),
    english: raw.languages.some((l) => ENGLISH.has(l)),
    blackAndWhite: colors.has("black-and-white"),
    director: raw.directors.join(" & "),
  };
  return { card: { id: raw.qid, name, facts }, fame: raw.sitelinks, minutesAll: raw.minutes };
}

interface BankQuestion extends Question {
  /** False if a film's fact is too close to call for this question. */
  clear(film: Film): boolean;
}

function bank(): BankQuestion[] {
  const out: BankQuestion[] = [];
  const always = () => true;
  for (const y of [1960, 1970, 1980, 1990, 2000, 2010]) {
    out.push({ id: `before-${y}`, label: `Before ${y}`, text: `Released before ${y}?`, test: { op: "lt", fact: "year", value: y }, group: "Year", clear: always });
  }
  const runtime = (id: string, label: string, text: string, op: "lt" | "gt", value: number) =>
    out.push({
      id, label, text, test: { op, fact: "minutes", value }, group: "Runtime",
      clear: (f) => f.minutesAll.every((m) => Math.abs(m - value) > RUNTIME_MARGIN)
        && new Set(f.minutesAll.map((m) => m > value)).size === 1,
    });
  runtime("under-100", "Under 100 min", "Shorter than 100 minutes?", "lt", 100);
  runtime("over-2h", "Over 2 hours", "Longer than 2 hours?", "gt", 120);
  runtime("over-150", "Over 150 min", "Longer than 150 minutes?", "gt", 150);
  out.push({ id: "oscar", label: "Any Oscar", text: "Won an Oscar?", test: { op: "is", fact: "oscar" }, group: "Oscars", clear: always });
  out.push({ id: "best-picture", label: "Best Picture", text: "Won Best Picture?", test: { op: "is", fact: "bestPicture" }, group: "Oscars", clear: always });
  out.push({ id: "animated", label: "Animated", text: "Animated?", test: { op: "is", fact: "animated" }, group: "Look", clear: always });
  out.push({ id: "black-and-white", label: "Black and white", text: "In black and white?", test: { op: "is", fact: "blackAndWhite" }, group: "Look", clear: always });
  out.push({ id: "not-english", label: "Not in English", text: "Not in English?", test: { op: "isnt", fact: "english" }, group: "Language", clear: always });
  for (const [id, who] of [["spielberg", "Steven Spielberg"], ["cameron", "James Cameron"], ["nolan", "Christopher Nolan"], ["hitchcock", "Alfred Hitchcock"], ["scorsese", "Martin Scorsese"], ["miyazaki", "Hayao Miyazaki"]] as const) {
    out.push({ id, label: who.split(" ").at(-1)!, text: `Directed by ${who.split(" ").at(-1)}?`, test: { op: "eq", fact: "director", value: who }, group: "Director", clear: always });
  }
  return out;
}

/** Most questions per group on one board. Every group appears at least once. */
const CAPS: Record<string, number> = { Year: 4, Runtime: 3, Oscars: 2, Look: 2, Language: 1, Director: 2 };
const GROUPS = Object.keys(CAPS);
const MAX_TRIES = 6;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * Difficulty profiles: the careful bot's target chances of par, par + 1 and
 * par + 2, and how hard to push down blind bisection. Random play is always
 * held to the skill's 5% bar.
 */
const PROFILES = {
  approachable: { careful: [0.5, 0.4, 0.1], greedyWeight: 0 },
  typical: { careful: [0.3, 0.45, 0.25], greedyWeight: 0.3 },
  hard: { careful: [0.1, 0.4, 0.5], greedyWeight: 0.6 },
} as const;
type Profile = keyof typeof PROFILES;
let profile: Profile = "typical";
/** Films from boards already used: allowed back on a board at `reuseCost` each, never as the hidden film. */
let reused = new Set<string>();
let reuseCost = Infinity;

interface Candidate {
  puzzle: Puzzle;
  par: number;
  /** Chance that always taking the most even split reaches par. */
  greedy: number;
  /** Chance that picking any useful scan at random reaches par. */
  random: number;
  /** Careful bot's chance of par, par + 1, par + 2. */
  careful: number[];
  optimalOpeners: number;
  /** Lower is better. */
  cost: number;
}

/** Cost of a board that is not a puzzle yet, so the search can still climb towards one. */
interface Miss {
  puzzle?: undefined;
  cost: number;
}

function evaluate(cards: Card[], questions: Question[], wantPar: number): Candidate | Miss {
  const base = new Board({ topic: "films", cards, questions, target: cards[0]!.id });
  if (!base.yes.every((_, q) => base.useful(FULL, q))) return { cost: 15 };
  // Two questions that split the board the same way (or as mirror images) would just confuse.
  const splits = new Set(base.yes.map((m) => Math.min(m, FULL & ~m)));
  if (splits.size !== base.yes.length) return { cost: 12 };
  const par = base.par;
  if (!Number.isFinite(par)) return { cost: 14 };
  if (par !== wantPar) return { cost: 8 + Math.abs(par - wantPar) };
  const optimalOpeners = base.options(FULL, 0).filter((q) => base.worstAfter(FULL, 0, q) === par).length;
  let best: Candidate | null = null;
  let deepest = 0;
  const repeats = cards.filter((c) => reused.has(c.id)).length;
  cards.forEach((card) => {
    if (reused.has(card.id)) return;
    const puzzle: Puzzle = { topic: "films", cards, questions, target: card.id };
    const board = new Board(puzzle);
    const isolation = board.shortestIsolation();
    deepest = Math.max(deepest, isolation);
    if (isolation !== par) return;
    const bot = bots(board);
    const g = winRate(board, bot.greedy, MAX_TRIES);
    const r = winRate(board, bot.random, MAX_TRIES);
    const c = distribution(board, bot.careful, MAX_TRIES);
    // Tapping down (or up) the list must never win.
    const lazy = winRate(board, bot.first, MAX_TRIES) + winRate(board, bot.last, MAX_TRIES);
    const careful = [par, par + 1, par + 2].map((n) => c.get(n) ?? 0);
    // Targets from the game-generation skill: random wins <= 5%, blind bisection <= 40%;
    // and a careful player should land across Purrfect / Great / Cleared, not all in one.
    const want = PROFILES[profile];
    const cost =
      60 * Math.max(0, r - 0.04) + 5 * Math.max(0, g - 0.3) + want.greedyWeight * g +
      careful.reduce((sum, x, i) => sum + Math.abs(x - want.careful[i]!), 0) + 2 * lazy + (repeats ? reuseCost * repeats : 0);
    if (!best || cost < best.cost) best = { puzzle, par, greedy: g, random: r, careful, optimalOpeners, cost };
  });
  return best ?? { cost: 6 + par - deepest };
}

function sortCards(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => (a.facts.year as number) - (b.facts.year as number) || a.name.localeCompare(b.name));
}

/** Questions from the bank that are clear for every film, split the board 3+/3+, and respect the caps. */
function usableQuestions(films: Film[], questionBank: BankQuestion[]): BankQuestion[] {
  return questionBank.filter((q) => {
    if (!films.every((f) => q.clear(f))) return false;
    const probe = new Board({ topic: "x", cards: films.map((f) => f.card), questions: [q], target: films[0]!.card.id });
    const yes = popcount(probe.yes[0]!);
    return yes >= 2 && yes <= BOARD_SIZE - 2;
  });
}

function withinCaps(qs: BankQuestion[]): boolean {
  const count: Record<string, number> = {};
  for (const q of qs) count[q.group] = (count[q.group] ?? 0) + 1;
  return GROUPS.every((g) => (count[g] ?? 0) >= 1 && (count[g] ?? 0) <= CAPS[g]!);
}

/** Simulated annealing over boards: swap films and questions to make the greedy trap bite. */
function anneal(pool: Film[], questionBank: BankQuestion[], wantPar: number, steps: number, rand: () => number): Candidate | null {
  let films = shuffle(pool, rand).slice(0, BOARD_SIZE);
  let qs: BankQuestion[] = [];
  for (const q of shuffle(usableQuestions(films, questionBank), rand)) {
    if (qs.filter((x) => x.group === q.group).length < CAPS[q.group]!) qs.push(q);
  }
  const score = (fs: Film[], q: BankQuestion[]): Candidate | Miss => {
    if (!withinCaps(q) || !fs.every((f) => q.every((x) => x.clear(f)))) return { cost: 20 };
    q = [...q].sort((a, b) => questionBank.indexOf(a) - questionBank.indexOf(b));
    return evaluate(sortCards(fs.map((f) => f.card)), q.map(({ id, group, label, text, test }) => ({ id, group, label, text, test })), wantPar);
  };
  let current = score(films, qs);
  let best: Candidate | null = current.puzzle ? current : null;
  for (let step = 0; step < steps; step++) {
    const temp = 0.3 * (1 - step / steps) + 0.01;
    let nf = films;
    let nq = qs;
    const r = rand();
    if (r < 0.55) {
      const outside = pool.filter((f) => !films.includes(f));
      nf = [...films];
      nf[Math.floor(rand() * nf.length)] = outside[Math.floor(rand() * outside.length)]!;
    } else if (r < 0.85 || qs.length >= 14) {
      const options = usableQuestions(films, questionBank).filter((q) => !qs.includes(q));
      if (!options.length) continue;
      nq = [...qs];
      nq[Math.floor(rand() * nq.length)] = options[Math.floor(rand() * options.length)]!;
    } else if (r < 0.93 && qs.length > GROUPS.length) {
      nq = qs.filter((_, i) => i !== Math.floor(rand() * qs.length));
    } else {
      const options = usableQuestions(films, questionBank).filter((q) => !qs.includes(q));
      if (!options.length) continue;
      nq = [...qs, options[Math.floor(rand() * options.length)]!];
    }
    const next = score(nf, nq);
    if (next.cost <= current.cost || rand() < Math.exp((current.cost - next.cost) / temp)) {
      films = nf;
      qs = nq;
      current = next;
      if (next.puzzle && (!best || next.cost < best.cost)) best = next;
    }
  }
  return best;
}

function main() {
  const arg = (name: string, fallback: string) => {
    const i = process.argv.indexOf(`--${name}`);
    return i === -1 ? fallback : process.argv[i + 1] ?? fallback;
  };
  const seed = Number(arg("seed", "16"));
  const trials = Number(arg("steps", "3000"));
  const restarts = Number(arg("restarts", "4"));
  const wantPar = Number(arg("par", "4"));
  const poolSize = Number(arg("pool", "90"));
  const outFile = arg("out", "");
  const chosen = arg("profile", "typical");
  if (!(chosen in PROFILES)) throw new Error(`--profile must be one of ${Object.keys(PROFILES).join(", ")}`);
  profile = chosen as Profile;
  const avoid = new Set<string>();
  for (const file of arg("avoid", "").split(",").filter(Boolean)) {
    const raw = JSON.parse(readFileSync(file, "utf8")) as {
      puzzle?: Puzzle;
      puzzles?: { game: string; puzzle: Puzzle }[];
      levels?: { puzzle: Puzzle }[];
    };
    const boards = [raw.puzzle, ...(raw.puzzles ?? []).filter((p) => p.game === "cat-scan").map((p) => p.puzzle), ...(raw.levels ?? []).map((l) => l.puzzle)];
    for (const b of boards) for (const c of b?.cards ?? []) avoid.add(c.id);
  }

  const data = JSON.parse(readFileSync(join(here, "../data/wikidata.json"), "utf8")) as { retrieved: string; films: RawFilm[] };
  const films: Film[] = [];
  const skipped: string[] = [];
  for (const raw of data.films) {
    const f = derive(raw);
    if (typeof f === "string") skipped.push(f);
    else films.push(f);
  }
  // --reuse-cost lets avoided films back onto a board at a price (never as the hidden film).
  reuseCost = Number(arg("reuse-cost", "Infinity"));
  reused = avoid;
  const pool = films.filter((f) => Number.isFinite(reuseCost) || !avoid.has(f.card.id)).sort((a, b) => b.fame - a.fame).slice(0, poolSize);
  console.error(`Pool: ${pool.length} films (${skipped.length} skipped, ${avoid.size} avoided) · profile ${profile}`);

  const rand = rng(seed);
  const questionBank = bank();
  let best: Candidate | null = null;
  for (let run = 0; run < restarts; run++) {
    const c = anneal(pool, questionBank, wantPar, trials, rand);
    if (c) console.error(`run ${run}: greedy wins ${(c.greedy * 100).toFixed(0)}% random ${(c.random * 100).toFixed(1)}% careful ${c.careful.map((x) => (x * 100).toFixed(0)).join("/")}`);
    if (c && (!best || c.cost < best.cost)) best = c;
  }
  if (!best) throw new Error("No puzzle found; try more trials or another seed.");

  // Show questions grouped, in bank order (Year, Runtime, Oscars, Look, Language, Director).
  const order = questionBank.map((q) => q.id);
  const questions = [...best.puzzle.questions].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const puzzle = { ...best.puzzle, questions, source: `Wikidata (CC0), retrieved ${data.retrieved}` };
  if (!isValidPuzzle(puzzle)) throw new Error("Generated puzzle failed validation");
  const board = new Board(puzzle);
  console.error(`par ${best.par} · in ${MAX_TRIES} lives greedy wins ${(best.greedy * 100).toFixed(0)}% · random ${(best.random * 100).toFixed(1)}% · careful par/+1/+2 ${best.careful.map((x) => (x * 100).toFixed(0)).join("/")}% · ${best.optimalOpeners} optimal openers`);
  console.error(`target: ${puzzle.cards[board.target]!.name}`);
  console.error(`route: ${board.route().map((q) => `${puzzle.questions[q]!.text} ${board.targetSays(q) ? "yes" : "no"}`).join(" → ")}`);
  // Keep the queue position of an existing file: `queued` decides the game's day.
  const previous = outFile && existsSync(outFile) ? (JSON.parse(readFileSync(outFile, "utf8")) as { queued?: string }) : {};
  const queued = previous.queued ?? new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const json = JSON.stringify({ game: "cat-scan", queued, puzzle }, null, 2) + "\n";
  if (outFile) writeFileSync(outFile, json);
  else process.stdout.write(json);
}

main();
