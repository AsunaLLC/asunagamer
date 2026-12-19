/** Pure rules for Littermates. No DOM here, so it is easy to test. */
import { aboveChance, grade } from "@purrhaps/play/grade";
import { countLabel } from "@purrhaps/play/labels";
import { SHARE_EMOJI } from "@purrhaps/theme";

export interface Species {
  name: string;
  latin: string;
}

export interface Round {
  /** Difficulty shown to the player, e.g. "Warm-up" or "Brutal". */
  level: string;
  /** Four species, in on-screen order. */
  species: Species[];
  /**
   * Indices into `species` in tree order: [kin, kin, next, outsider].
   * The tree is (((kin, kin), next), outsider), so exactly one pair is right.
   */
  tree: number[];
  /** The clade that unites the kin pair. */
  clade: string;
  /** One-line explanation for the reveal and the results review. */
  why: string;
}

export interface Puzzle {
  rounds: Round[];
  /** Where the family trees come from, shown in the review. */
  source: string;
}

export const SPECIES_PER_ROUND = 4;
export const MIN_ROUNDS = 3;
/** Six rounds of three tries fit the 18 tries in package.json `maxTries`. */
export const MAX_ROUNDS = 6;
/** Every round gets its own tries; running out reveals the pair and moves on. */
export const TRIES_PER_ROUND = 3;
/** Points for finding a round's pair on try 1, 2 or 3; 0 if the tries run out. */
export const POINTS = [3, 2, 1] as const;
export const MAX_POINTS_PER_ROUND = POINTS[0];
/** A random guess per try finds a round's pair on try 1, 2 or 3 one time in six each, else never. */
const GUESS_ODDS: Record<number, number> = { 0: 1 / 2, 3: 1 / 6, 2: 1 / 6, 1: 1 / 6 };

/**
 * The chance line in points: the fewest points that random guessing reaches or stays under 90% of the
 * time over `rounds` rounds (exact, from GUESS_ODDS). 10 of 18 over six rounds, 6 of 9 over three.
 * That many points or fewer is Knocked off.
 */
export function chancePoints(rounds: number): number {
  let dist = [1];
  for (let r = 0; r < rounds; r++) {
    const next = Array<number>(dist.length + MAX_POINTS_PER_ROUND).fill(0);
    dist.forEach((p, a) => {
      for (const [b, q] of Object.entries(GUESS_ODDS)) next[a + Number(b)]! += p * q;
    });
    dist = next;
  }
  let sum = 0;
  for (let k = 0; k < dist.length; k++) if ((sum += dist[k]!) >= 0.9) return k;
  return dist.length - 1;
}

/** Two species indices, ascending. */
export type Pick = [number, number];

/** A guess either finds the pair or misses. */
export type Mark = "hit" | "miss";

export interface State {
  /** Every guess in order. Rounds are played one after another. */
  picks: Pick[];
  /** Rounds whose reveal the player has moved past. */
  advanced: number;
}

export type Status = "playing" | "won" | "lost";

// ---------------------------------------------------------------- validation

const LIMITS = { name: 32, latin: 48, level: 16, clade: 32, why: 240, source: 160 } as const;

function text(s: unknown, max: number): s is string {
  return typeof s === "string" && s.trim() !== "" && s.length <= max && !/[\r\n]/.test(s);
}

function isIndex(n: unknown): n is number {
  return Number.isInteger(n) && (n as number) >= 0 && (n as number) < SPECIES_PER_ROUND;
}

function isSpecies(s: unknown): s is Species {
  if (typeof s !== "object" || s === null) return false;
  const x = s as Record<string, unknown>;
  return text(x.name, LIMITS.name) && text(x.latin, LIMITS.latin);
}

export function isValidRound(r: unknown): r is Round {
  if (typeof r !== "object" || r === null) return false;
  const x = r as Record<string, unknown>;
  return (
    text(x.level, LIMITS.level) &&
    text(x.clade, LIMITS.clade) &&
    text(x.why, LIMITS.why) &&
    Array.isArray(x.species) &&
    x.species.length === SPECIES_PER_ROUND &&
    x.species.every(isSpecies) &&
    new Set((x.species as Species[]).map((s) => s.name)).size === SPECIES_PER_ROUND &&
    Array.isArray(x.tree) &&
    x.tree.length === SPECIES_PER_ROUND &&
    x.tree.every(isIndex) &&
    new Set(x.tree).size === SPECIES_PER_ROUND
  );
}

/** The day's payload: a few rounds, no species repeated, and a source. */
export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const x = p as Record<string, unknown>;
  if (!text(x.source, LIMITS.source) || !Array.isArray(x.rounds)) return false;
  if (x.rounds.length < MIN_ROUNDS || x.rounds.length > MAX_ROUNDS || !x.rounds.every(isValidRound)) return false;
  const names = (x.rounds as Round[]).flatMap((r) => r.species.map((s) => s.name.toLowerCase()));
  return new Set(names).size === names.length;
}

// --------------------------------------------------------------------- moves

export function isPick(p: unknown): p is Pick {
  return Array.isArray(p) && p.length === 2 && p.every(isIndex) && (p[0] as number) < (p[1] as number);
}

export function toPick(a: number, b: number): Pick {
  return a < b ? [a, b] : [b, a];
}

export function kinOf(round: Round): Pick {
  return toPick(round.tree[0] ?? 0, round.tree[1] ?? 1);
}

export function markOf(round: Round, pick: Pick): Mark {
  const kin = kinOf(round);
  return pick.every((i) => kin.includes(i)) ? "hit" : "miss";
}

const samePick = (a: Pick, b: Pick) => a[0] === b[0] && a[1] === b[1];

/**
 * Tap handling for the four cards: tapping a selected card drops it, and a
 * third tap replaces the older of the two selections.
 */
export function toggleSelection(selected: readonly number[], i: number): number[] {
  if (selected.includes(i)) return selected.filter((s) => s !== i);
  return [...selected, i].slice(-2);
}

// ------------------------------------------------------------------ progress

export interface RoundPlay {
  picks: Pick[];
  marks: Mark[];
  found: boolean;
  /** Found, or out of tries: either way the round is over. */
  over: boolean;
  /** Points earned: 3, 2 or 1 for a find on try 1, 2 or 3; 0 otherwise. */
  points: number;
}

export interface Progress {
  rounds: RoundPlay[];
  /** Index of the round being played (or the last one, once over). */
  current: number;
  /** Guesses in all rounds so far. */
  used: number;
  /** Tries left in the current round. */
  left: number;
  points: number;
  maxPoints: number;
  /** 0..100: points rescaled so the chance line (`chancePoints`) is 0 and every point is 100. */
  score: number;
  /** Rounds that are over. */
  resolved: number;
  finished: boolean;
  status: Status;
}

/** A round's score out of 100: its points over the most it could earn. */
export function roundScore(points: number): number {
  return Math.round((100 * points) / MAX_POINTS_PER_ROUND);
}

/** Replay the guesses: a round lasts until its pair is found or its tries run out. */
export function progressOf(state: State, puzzle: Puzzle): Progress {
  const total = puzzle.rounds.length;
  const rounds: RoundPlay[] = puzzle.rounds.map(() => ({ picks: [], marks: [], found: false, over: false, points: 0 }));
  let r = 0;
  for (const p of state.picks) {
    const round = puzzle.rounds[r];
    const play = rounds[r];
    if (!round || !play) break;
    const mark = markOf(round, p);
    play.picks.push(p);
    play.marks.push(mark);
    if (mark === "hit") {
      play.found = true;
      play.points = POINTS[play.picks.length - 1] ?? 0;
    }
    if (mark === "hit" || play.picks.length >= TRIES_PER_ROUND) {
      play.over = true;
      r++;
    }
  }
  const resolved = rounds.filter((x) => x.over).length;
  const finished = resolved === total;
  const points = rounds.reduce((sum, x) => sum + x.points, 0);
  const maxPoints = total * MAX_POINTS_PER_ROUND;
  const score = aboveChance(points, chancePoints(total), maxPoints);
  const current = Math.min(r, total - 1);
  return {
    rounds,
    current,
    used: state.picks.length,
    left: finished ? 0 : TRIES_PER_ROUND - (rounds[current]?.picks.length ?? 0),
    points,
    maxPoints,
    score,
    resolved,
    finished,
    status: !finished ? "playing" : grade({ score }).outcome,
  };
}

export function statusOf(state: State, puzzle: Puzzle): Status {
  return progressOf(state, puzzle).status;
}

/** Why a guess isn't allowed right now, or null if it is. */
export function guessProblem(state: State, puzzle: Puzzle, pick: Pick): string | null {
  const prog = progressOf(state, puzzle);
  if (prog.finished || isRevealing(state, prog)) return "This round is over.";
  if (prog.rounds[prog.current]?.picks.some((p) => samePick(p, pick))) return "You already tried that pair.";
  return null;
}

/** True while a finished round's answer is on screen, waiting for "Next". */
export function isRevealing(state: State, prog: Progress): boolean {
  return state.advanced < prog.resolved;
}

/**
 * Pairs still possible in a round, given its earlier marks. Used by tests and
 * the difficulty bots; the game never shows it.
 */
export function candidates(round: Round, tried: readonly Pick[], marks: readonly Mark[]): Pick[] {
  const all: Pick[] = [];
  for (let a = 0; a < SPECIES_PER_ROUND; a++) for (let b = a + 1; b < SPECIES_PER_ROUND; b++) all.push([a, b]);
  return all.filter((c) => {
    const pretend: Round = { ...round, tree: [c[0], c[1], ...[0, 1, 2, 3].filter((i) => !c.includes(i))] };
    return tried.every((t, k) => markOf(pretend, t) === marks[k]);
  });
}

// ------------------------------------------------------------------- scoring

/** Points over every round: "13/18 points". A count, the same on a win or a loss. */
export function scoreLabel(prog: Progress): string {
  return countLabel(prog.points, prog.maxPoints, "points");
}

/** Spoiler-free: one row of marks per round, then a cat face for how it went. */
export function shareBody(state: State, puzzle: Puzzle): string {
  const prog = progressOf(state, puzzle);
  const rows = prog.rounds.filter((r) => r.picks.length > 0).map((r) => r.marks.map((m) => SHARE_EMOJI[m]).join(""));
  const face = prog.status !== "won" ? "🙀" : prog.points === prog.maxPoints ? "😻" : "😺";
  return [...rows, face].join("\n");
}

export interface Result {
  outcome: "won" | "lost";
  tries: number;
  shareBody: string;
  scoreLabel: string;
  score: number;
  perfect: boolean;
}

/**
 * The payload for `client.complete()`. Only meaningful once finished. The
 * score is the points above the chance line, and the outcome and tier
 * follow it.
 */
export function resultOf(state: State, puzzle: Puzzle): Result {
  const prog = progressOf(state, puzzle);
  return {
    ...grade({ score: prog.score, perfect: prog.points === prog.maxPoints }),
    tries: Math.max(1, Math.min(prog.used, MAX_ROUNDS * TRIES_PER_ROUND)),
    shareBody: shareBody(state, puzzle),
    scoreLabel: scoreLabel(prog),
  };
}

// ------------------------------------------------------------------- restore

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, puzzle: Puzzle): State {
  const state: State = { picks: [], advanced: 0 };
  if (typeof saved !== "object" || saved === null) return state;
  const raw = saved as Partial<Record<keyof State, unknown>>;
  for (const p of Array.isArray(raw.picks) ? raw.picks : []) {
    if (!isPick(p)) break;
    const pick: Pick = [p[0], p[1]];
    if (guessProblem({ picks: state.picks, advanced: Number.MAX_SAFE_INTEGER }, puzzle, pick) !== null) break;
    state.picks.push(pick);
  }
  const prog = progressOf(state, puzzle);
  const advanced = Number.isInteger(raw.advanced) ? (raw.advanced as number) : 0;
  // Only the latest finished round can still be waiting on its reveal.
  state.advanced = Math.max(0, prog.resolved - 1, Math.min(advanced, prog.resolved));
  return state;
}

// --------------------------------------------------------------------- voice

/** Short Mewtex quips, picked by position, never at random. */
const LINES: Record<Mark | "late" | "out", readonly string[]> = {
  hit: ["Lucky guess.", "Fine. That one was easy.", "Hmph. Noted.", "You've been reading Wikipedia."],
  late: ["Took you long enough.", "Got there eventually.", "Sniffed it out. Barely."],
  miss: ["Keep sniffing.", "Pick again.", "Looks can lie."],
  out: ["That round's mine.", "Next one's harder.", "Told you looks can lie."],
};

/** `late` is a find after at least one miss in the round; `out` is a round lost. */
export function voiceLine(mark: Mark | "late" | "out", guess: number, puzzleNumber: number): string {
  const lines = LINES[mark];
  return lines[Math.abs(guess + puzzleNumber) % lines.length] ?? lines[0]!;
}
