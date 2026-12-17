/** Pure rules for Wiki Pulse. No DOM here, so it is easy to test. */
import { OUT_OF_TRIES, triesLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import { addDays, isIsoDate } from "./dates";

/** Five graphs to match. */
export const GRAPHS = 5;
/** Six subjects: one per graph plus a decoy with no graph. */
export const SUBJECTS = 6;
/** Tries: each wrong answer costs one. This is also the game's `maxTries`. */
export const LIVES = 3;
export const LETTERS = ["A", "B", "C", "D", "E"] as const;
/** Score lost per missed answer on a win: 100, 85, 70. */
const MISS_PENALTY = 15;
/** Score per matched graph when the tries run out: 0..40. */
const LOSS_PAIR_POINTS = 10;

export interface Note {
  date: string;
  text: string;
}

export interface Subject {
  name: string;
  /** A few words that place the subject, never a date. */
  kind: string;
  /** The English Wikipedia title the views were fetched for. */
  article: string;
}

export interface Graph {
  /** Index into `subjects`: the true answer for this graph. */
  subject: number;
  /** Average daily views for each week from `source.start`; null = no views logged under that title yet. */
  views: (number | null)[];
  /** The single busiest day in the window. */
  peak: { date: string; views: number };
  /** One or two sentences explaining the shape, shown once matched. */
  story: string;
  /** Dated explanations of the spikes, drawn as markers on the curve. */
  notes: Note[];
}

export interface Source {
  project: string;
  agent: string;
  /** First day of week 0 (ISO date). */
  start: string;
  weeks: number;
  /** When the series were fetched (ISO date). */
  fetched: string;
}

export interface Puzzle {
  source: Source;
  /** In the order the game lists them. Exactly one has no graph. */
  subjects: Subject[];
  /** In the order the game shows them, lettered A to E. */
  graphs: Graph[];
  /** Why the decoy subject has no graph, shown in the review. */
  decoy: string;
}

/** One answer: "graph `graph` is subject `subject`". (Saved as `pounces` since 0.1.0.) */
export interface Answer {
  graph: number;
  subject: number;
}

export interface State {
  pounces: Answer[];
}

export type Status = "playing" | "won" | "lost";

/** Last day of the window. */
export function windowEnd(source: Pick<Source, "start" | "weeks">): string {
  return addDays(source.start, source.weeks * 7 - 1);
}

// ---------------------------------------------------------------- validation

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isText(x: unknown, max: number): x is string {
  return typeof x === "string" && x.trim().length > 0 && x.length <= max && !/[\u0000-\u001f\u007f]/.test(x);
}

function isCount(x: unknown): x is number {
  return Number.isSafeInteger(x) && (x as number) >= 0;
}

function isIndex(x: unknown, size: number): x is number {
  return Number.isInteger(x) && (x as number) >= 0 && (x as number) < size;
}

const isGraphIndex = (x: unknown): x is number => isIndex(x, GRAPHS);
const isSubjectIndex = (x: unknown): x is number => isIndex(x, SUBJECTS);

function isSource(x: unknown): x is Source {
  if (!isRecord(x)) return false;
  return (
    isText(x.project, 40) &&
    isText(x.agent, 20) &&
    isIsoDate(x.start) &&
    Number.isInteger(x.weeks) &&
    (x.weeks as number) >= 26 &&
    (x.weeks as number) <= 1000 &&
    isIsoDate(x.fetched)
  );
}

function isSubject(x: unknown): x is Subject {
  return isRecord(x) && isText(x.name, 32) && isText(x.kind, 40) && isText(x.article, 200);
}

function inWindow(date: unknown, source: Source): date is string {
  return isIsoDate(date) && date >= source.start && date <= windowEnd(source);
}

function isGraph(x: unknown, source: Source): x is Graph {
  if (!isRecord(x) || !isSubjectIndex(x.subject) || !isText(x.story, 240)) return false;
  const { views, peak, notes } = x;
  if (!Array.isArray(views) || views.length !== source.weeks) return false;
  if (!views.every((v) => v === null || isCount(v))) return false;
  const top = Math.max(0, ...views.map((v) => (v as number | null) ?? 0));
  if (top === 0) return false;
  if (!isRecord(peak) || !inWindow(peak.date, source) || !isCount(peak.views) || peak.views < top) return false;
  if (!Array.isArray(notes) || notes.length > 4) return false;
  return notes.every((n) => isRecord(n) && inWindow(n.date, source) && isText(n.text, 120));
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (!isRecord(p) || !isSource(p.source) || !isText(p.decoy, 240)) return false;
  const { subjects, graphs } = p;
  if (!Array.isArray(subjects) || subjects.length !== SUBJECTS || !subjects.every(isSubject)) return false;
  if (new Set(subjects.map((s) => s.name)).size !== SUBJECTS) return false;
  const source = p.source;
  if (!Array.isArray(graphs) || graphs.length !== GRAPHS || !graphs.every((g) => isGraph(g, source))) return false;
  return new Set(graphs.map((g: Graph) => g.subject)).size === GRAPHS;
}

/** The subject with no graph. */
export function decoyOf(puzzle: Puzzle): number {
  const used = new Set(puzzle.graphs.map((g) => g.subject));
  return puzzle.subjects.findIndex((_, s) => !used.has(s));
}

// --------------------------------------------------------------------- rules

export interface Progress {
  /** For each graph, the subject matched to it, or null. */
  matched: (number | null)[];
  /** For each graph, subjects already ruled out by a wrong answer, in order. */
  ruledOut: number[][];
  /** For each graph, every answer given for it in order: true = right. */
  attempts: boolean[][];
  misses: number;
  /** The graph matched for free because only one subject could still fit it, if any. */
  autoMatched: number | null;
  status: Status;
}

/**
 * The graph being asked about: graphs are five questions taken in order, so
 * it is the first one not yet matched (null once every graph is matched).
 */
export function currentGraph(progress: Pick<Progress, "matched">): number | null {
  const g = progress.matched.indexOf(null);
  return g < 0 ? null : g;
}

/** Subjects that could still be the answer for graph `g`. */
export function fitsFor(progress: Pick<Progress, "matched" | "ruledOut">, g: number): number[] {
  return Array.from({ length: SUBJECTS }, (_, s) => s).filter(
    (s) => !progress.matched.includes(s) && !(progress.ruledOut[g] ?? []).includes(s),
  );
}

/** Can this answer be given now? (Game on, it's the current graph, subject free, pair not tried.) */
export function canAnswer(progress: Progress, answer: Answer): boolean {
  const { graph, subject } = answer;
  return (
    progress.status === "playing" &&
    isGraphIndex(graph) &&
    isSubjectIndex(subject) &&
    graph === currentGraph(progress) &&
    !progress.matched.includes(subject) &&
    !(progress.ruledOut[graph] ?? []).includes(subject)
  );
}

/** Replay answers from the start. Illegal answers are ignored. */
export function progressOf(state: State, puzzle: Puzzle, lives = LIVES): Progress {
  const p: Progress = {
    matched: Array(GRAPHS).fill(null),
    ruledOut: Array.from({ length: GRAPHS }, () => []),
    attempts: Array.from({ length: GRAPHS }, () => []),
    misses: 0,
    autoMatched: null,
    status: "playing",
  };
  for (const answer of state.pounces) {
    if (!canAnswer(p, answer)) continue;
    const hit = puzzle.graphs[answer.graph]?.subject === answer.subject;
    p.attempts[answer.graph]?.push(hit);
    if (hit) p.matched[answer.graph] = answer.subject;
    else {
      p.ruledOut[answer.graph]?.push(answer.subject);
      p.misses++;
    }
    settle(p, puzzle, lives);
  }
  return p;
}

function settle(p: Progress, puzzle: Puzzle, lives: number) {
  if (p.misses >= lives) {
    p.status = "lost";
    return;
  }
  // A graph falls into place once only one subject could still fit it.
  for (let g = currentGraph(p); g !== null; g = currentGraph(p)) {
    const fits = fitsFor(p, g);
    if (fits.length !== 1) break;
    p.matched[g] = puzzle.graphs[g]?.subject ?? null;
    p.autoMatched ??= g;
  }
  if (p.matched.every((m) => m !== null)) p.status = "won";
}

/** Only legal answers, so the saved log never holds junk. */
export function applyAnswer(state: State, puzzle: Puzzle, answer: Answer, lives = LIVES): State | null {
  if (!canAnswer(progressOf(state, puzzle, lives), answer)) return null;
  return { pounces: [...state.pounces, { graph: answer.graph, subject: answer.subject }] };
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, puzzle: Puzzle, lives = LIVES): State {
  const list = isRecord(saved) && Array.isArray(saved.pounces) ? saved.pounces : [];
  let state: State = { pounces: [] };
  for (const x of list as unknown[]) {
    if (!isRecord(x) || !isGraphIndex(x.graph) || !isSubjectIndex(x.subject)) continue;
    state = applyAnswer(state, puzzle, { graph: x.graph, subject: x.subject }, lives) ?? state;
  }
  return state;
}

// ------------------------------------------------------------------- scoring

export interface Result {
  outcome: "won" | "lost";
  tries: number;
  score: number;
  perfect: boolean;
  scoreLabel: string;
  shareBody: string;
}

export function matchedCount(p: Progress): number {
  return p.matched.filter((m) => m !== null).length;
}


/** Attempts model: fewer wrong answers is better. Null while still playing. */
export function resultOf(p: Progress, lives = LIVES): Result | null {
  if (p.status === "playing") return null;
  const won = p.status === "won";
  const matched = matchedCount(p);
  return {
    outcome: p.status,
    tries: won ? p.misses + 1 : lives,
    score: won ? Math.max(0, 100 - MISS_PENALTY * p.misses) : LOSS_PAIR_POINTS * matched,
    perfect: won && p.misses === 0,
    scoreLabel: won ? triesLabel(p.misses + 1, lives) : OUT_OF_TRIES,
    shareBody: shareBody(p, lives),
  };
}

/** Spoiler-free: per graph, its answers in order. Emoji live here and only here. */
export function shareBody(p: Progress, lives = LIVES): string {
  const row = LETTERS.map((letter, g) => {
    const marks = (p.attempts[g] ?? []).map((hit) => (hit ? SHARE_EMOJI.hit : SHARE_EMOJI.miss)).join("");
    if (p.autoMatched === g) return `${letter}${marks}${SHARE_EMOJI.hit}`;
    return `${letter}${marks || "⬜"}`;
  }).join(" ");
  const left = Math.max(0, lives - p.misses);
  const tail = p.status === "won" ? `${PAW.repeat(left)} Curiosity didn't kill this cat.` : "😿 Curiosity killed the cat.";
  return `📈 ${row}\n${tail}`;
}

// ------------------------------------------------------------- reading aids

/**
 * The biggest distinct spikes: week indices by height, each at least
 * `gap` weeks from a bigger one and at least `floor` of the tallest.
 */
export function topWeeks(views: (number | null)[], count = 3, gap = 8, floor = 0.15): number[] {
  const max = Math.max(0, ...views.map((v) => v ?? 0));
  if (max === 0) return [];
  const order = views
    .map((v, i) => [v ?? 0, i] as const)
    .filter(([v]) => v >= max * floor)
    .sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const picked: number[] = [];
  for (const [, i] of order) {
    if (picked.every((j) => Math.abs(i - j) >= gap)) picked.push(i);
    if (picked.length === count) break;
  }
  return picked;
}
