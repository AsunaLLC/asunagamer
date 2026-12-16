/** Pure rules for Littermates. No DOM here, so it is easy to test. */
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
export const MAX_ROUNDS = 8;

/** Two species indices, ascending. */
export type Pick = [number, number];

/** hit: the littermates. near: one of the two is a littermate. miss: neither is. */
export type Mark = "hit" | "near" | "miss";

export interface State {
  /** Every pounce in order. Rounds are played one after another. */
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
  const shared = pick.filter((i) => kin.includes(i)).length;
  return shared === 2 ? "hit" : shared === 1 ? "near" : "miss";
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
}

export interface Progress {
  rounds: RoundPlay[];
  /** Index of the round being played (or the last one, once over). */
  current: number;
  used: number;
  left: number;
  found: number;
  outOfPaws: boolean;
  /** Rounds that are over: found, plus the one the paws ran out on. */
  resolved: number;
  finished: boolean;
  status: Status;
}

/** Replay the pounces: each round lasts until its pair is found. */
export function progressOf(state: State, puzzle: Puzzle, maxPaws: number): Progress {
  const total = puzzle.rounds.length;
  const rounds: RoundPlay[] = puzzle.rounds.map(() => ({ picks: [], marks: [], found: false }));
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
      r++;
    }
  }
  const used = state.picks.length;
  const found = rounds.filter((x) => x.found).length;
  const outOfPaws = used >= maxPaws && found < total;
  const finished = found === total || outOfPaws;
  return {
    rounds,
    current: Math.min(r, total - 1),
    used,
    left: Math.max(0, maxPaws - used),
    found,
    outOfPaws,
    resolved: found + (outOfPaws ? 1 : 0),
    finished,
    status: !finished ? "playing" : found === total ? "won" : "lost",
  };
}

export function statusOf(state: State, puzzle: Puzzle, maxPaws: number): Status {
  return progressOf(state, puzzle, maxPaws).status;
}

/** Why a pounce isn't allowed right now, or null if it is. */
export function pounceProblem(state: State, puzzle: Puzzle, maxPaws: number, pick: Pick): string | null {
  const prog = progressOf(state, puzzle, maxPaws);
  if (prog.finished || isRevealing(state, prog)) return "This round is over.";
  if (prog.rounds[prog.current]?.picks.some((p) => samePick(p, pick))) return "You already pounced on that pair.";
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

export function scoreLabel(prog: Progress, total: number): string {
  if (prog.status !== "won") return `${prog.found}/${total} pairs · out of paws`;
  return prog.used === total
    ? `${total} pairs in ${total} pounces · Purrfect pedigree`
    : `${total} pairs in ${prog.used} pounces`;
}

/**
 * Spoiler-free and emoji-only (the host forwards only known share formats):
 * one row of marks per round played, then a cat face and a paw per paw spared.
 */
export function shareBody(state: State, puzzle: Puzzle, maxPaws: number): string {
  const prog = progressOf(state, puzzle, maxPaws);
  const rows = prog.rounds.filter((r) => r.picks.length > 0).map((r) => r.marks.map((m) => SHARE_EMOJI[m]).join(""));
  const face = prog.status !== "won" ? "🙀" : prog.used === puzzle.rounds.length ? "😻" : "😺";
  return [...rows, prog.left > 0 ? `${face} ${"🐾".repeat(prog.left)}` : face].join("\n");
}

export interface Result {
  outcome: "won" | "lost";
  tries: number;
  shareBody: string;
  scoreLabel: string;
  score: number;
  perfect: boolean;
}

/** The payload for `client.complete()`. Only meaningful once finished. */
export function resultOf(state: State, puzzle: Puzzle, maxPaws: number): Result {
  const prog = progressOf(state, puzzle, maxPaws);
  const total = puzzle.rounds.length;
  const won = prog.status === "won";
  return {
    outcome: won ? "won" : "lost",
    tries: Math.max(1, Math.min(prog.used, maxPaws)),
    shareBody: shareBody(state, puzzle, maxPaws),
    scoreLabel: scoreLabel(prog, total),
    // Attempts model: every extra pounce costs 10, a clear is worth at least 40.
    score: won ? Math.max(40, 100 - 10 * (prog.used - total)) : Math.round((30 * prog.found) / total),
    perfect: won && prog.used === total,
  };
}

// ------------------------------------------------------------------- restore

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, puzzle: Puzzle, maxPaws: number): State {
  const state: State = { picks: [], advanced: 0 };
  if (typeof saved !== "object" || saved === null) return state;
  const raw = saved as Partial<Record<keyof State, unknown>>;
  for (const p of Array.isArray(raw.picks) ? raw.picks : []) {
    if (!isPick(p)) break;
    const pick: Pick = [p[0], p[1]];
    if (pounceProblem({ picks: state.picks, advanced: Number.MAX_SAFE_INTEGER }, puzzle, maxPaws, pick) !== null) break;
    state.picks.push(pick);
  }
  const prog = progressOf(state, puzzle, maxPaws);
  const advanced = Number.isInteger(raw.advanced) ? (raw.advanced as number) : 0;
  // Only the latest finished round can still be waiting on its reveal.
  state.advanced = Math.max(0, prog.resolved - 1, Math.min(advanced, prog.resolved));
  return state;
}

// --------------------------------------------------------------------- voice

/** Short Mewtex quips, picked by position, never at random. */
const LINES: Record<Mark | "late", readonly string[]> = {
  hit: ["Lucky pounce.", "Fine. That one was easy.", "Hmph. Noted.", "You've been reading Wikipedia."],
  late: ["Took you long enough.", "Got there eventually.", "Sniffed it out. Barely."],
  near: ["Warm.", "Getting warmer. Keep sniffing.", "Half right. Which half?"],
  miss: ["Cold.", "Wrong litter entirely.", "Ha. Not even close kin."],
};

/** `late` is a find after at least one miss in the round. */
export function voiceLine(mark: Mark | "late", pounce: number, puzzleNumber: number): string {
  const lines = LINES[mark];
  return lines[Math.abs(pounce + puzzleNumber) % lines.length] ?? lines[0]!;
}
