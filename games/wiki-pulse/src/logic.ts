/** Pure rules for Wiki Pulse. No DOM here, so it is easy to test. */
import { aboveChance, grade, type Graded } from "@purrhaps/play/grade";
import { countLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import { addDays, isIsoDate } from "./dates";

/** Five graphs to match. */
export const GRAPHS = 5;
/** Six subjects: one per graph plus a decoy with no graph. */
export const SUBJECTS = 6;
/** Tries per graph. A wrong answer uses one; running out shows the answer and moves on. */
export const TRIES_PER_GRAPH = 3;
/** The most answers a game can take: the game's `maxTries` (it has no shared lives). */
export const MAX_ANSWERS = GRAPHS * TRIES_PER_GRAPH;
/**
 * Points per graph: 3 right on the first try, 2 on the second, 1 on the third, 0 when
 * the answer is shown (three wrong answers, or one that leaves a single name).
 * Was two tries and 2/1/0 until 0.7.0 (user, 2026-12-19: "I got everything right but
 * the last one and got Knocked off. We should give more attempts so that the grading
 * scale is larger").
 */
export const POINTS_PER_GRAPH = TRIES_PER_GRAPH;
export const MAX_POINTS = GRAPHS * POINTS_PER_GRAPH;
/**
 * The pass bar, stated in the rules: 12 of 15 points. Random answers reach it
 * 4.9% of the time and 11 points 10.1% (exact, the same for every puzzle), so 11 is the chance line.
 */
export const PASS_POINTS = 12;
/** The chance line: one point under the pass bar. That many points is Knocked off; the score rescales the points above it. */
export const CHANCE_POINTS = PASS_POINTS - 1;

/** The 0..100 score: points above the chance line (12 is 25, Cleared; 14 is 75, Good; 15 is 100). */
export function ladderScore(points: number): number {
  return aboveChance(points, CHANCE_POINTS, MAX_POINTS);
}
export const LETTERS = ["A", "B", "C", "D", "E"] as const;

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

/** How a graph was settled: right on the first, second or third try, or the answer was shown. */
export type Verdict = "first" | "second" | "third" | "revealed";
const RIGHT_ON: Verdict[] = ["first", "second", "third"];

export interface Progress {
  /** For each graph, the subject settled for it (answered or shown), or null. */
  matched: (number | null)[];
  /** For each graph, subjects ruled out by a wrong answer, in order. */
  ruledOut: number[][];
  /** For each graph, every answer given for it in order: true = right. */
  attempts: boolean[][];
  /** For each graph, how it was settled, or null while open. */
  verdicts: (Verdict | null)[];
  /** Wrong answers over the whole game. */
  misses: number;
  status: Status;
}

/**
 * The graph being asked about: graphs are five questions taken in order, so
 * it is the first one not yet settled (null once every graph is settled).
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

/** Tries left on graph `g`. */
export function triesLeft(progress: Pick<Progress, "ruledOut">, g: number): number {
  return Math.max(0, TRIES_PER_GRAPH - (progress.ruledOut[g] ?? []).length);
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
export function progressOf(state: State, puzzle: Puzzle): Progress {
  const p: Progress = {
    matched: Array(GRAPHS).fill(null),
    ruledOut: Array.from({ length: GRAPHS }, () => []),
    attempts: Array.from({ length: GRAPHS }, () => []),
    verdicts: Array(GRAPHS).fill(null),
    misses: 0,
    status: "playing",
  };
  for (const answer of state.pounces) {
    if (!canAnswer(p, answer)) continue;
    const g = answer.graph;
    const truth = puzzle.graphs[g]?.subject ?? null;
    const hit = truth === answer.subject;
    p.attempts[g]?.push(hit);
    if (hit) {
      p.matched[g] = truth;
      p.verdicts[g] = RIGHT_ON[(p.ruledOut[g] ?? []).length] ?? "third";
    } else {
      p.ruledOut[g]?.push(answer.subject);
      p.misses++;
      // Out of tries, or only one name left (no real choice): show the answer and move on.
      if (triesLeft(p, g) === 0 || fitsFor(p, g).length === 1) {
        p.matched[g] = truth;
        p.verdicts[g] = "revealed";
      }
    }
    if (p.matched.every((m) => m !== null)) p.status = grade({ score: ladderScore(pointsOf(p)) }).outcome;
  }
  return p;
}

/** Only legal answers, so the saved log never holds junk. */
export function applyAnswer(state: State, puzzle: Puzzle, answer: Answer): State | null {
  if (!canAnswer(progressOf(state, puzzle), answer)) return null;
  return { pounces: [...state.pounces, { graph: answer.graph, subject: answer.subject }] };
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, puzzle: Puzzle): State {
  const list = isRecord(saved) && Array.isArray(saved.pounces) ? saved.pounces : [];
  let state: State = { pounces: [] };
  for (const x of list as unknown[]) {
    if (!isRecord(x) || !isGraphIndex(x.graph) || !isSubjectIndex(x.subject)) continue;
    state = applyAnswer(state, puzzle, { graph: x.graph, subject: x.subject }) ?? state;
  }
  return state;
}

// ------------------------------------------------------------------- scoring

/** Points for one graph: 3 first try, 2 on the second, 1 on the third, 0 when the answer was shown. */
export function graphPoints(verdict: Verdict | null): number {
  const at = verdict === null ? -1 : RIGHT_ON.indexOf(verdict);
  return at < 0 ? 0 : POINTS_PER_GRAPH - at;
}

/** Was the graph answered right (on any try)? */
export const isRight = (verdict: Verdict | null) => verdict !== null && verdict !== "revealed";

export function pointsOf(p: Pick<Progress, "verdicts">): number {
  return p.verdicts.reduce((sum, v) => sum + graphPoints(v), 0);
}

export interface Result {
  outcome: Graded["outcome"];
  tries: number;
  score: number;
  perfect: boolean;
  scoreLabel: string;
  shareBody: string;
}

/**
 * Points model: each graph scores 0 to 3 points out of 15, and the score
 * rescales the points above the chance line. Null while still playing.
 */
export function resultOf(p: Progress): Result | null {
  if (p.status === "playing") return null;
  const points = pointsOf(p);
  const answers = p.attempts.reduce((n, a) => n + a.length, 0);
  return {
    ...grade({ score: ladderScore(points), perfect: points === MAX_POINTS }),
    tries: Math.min(MAX_ANSWERS, Math.max(1, answers)),
    scoreLabel: countLabel(points, MAX_POINTS, "points"),
    shareBody: shareBody(p),
  };
}

/** Spoiler-free: per graph, its answers in order. Emoji live here and only here. */
export function shareBody(p: Progress): string {
  const row = LETTERS.map((letter, g) => {
    const marks = (p.attempts[g] ?? []).map((hit) => (hit ? SHARE_EMOJI.hit : SHARE_EMOJI.miss)).join("");
    return `${letter}${marks || "⬜"}`;
  }).join(" ");
  const tail = p.status === "won" ? `${PAW} Curiosity didn't kill this cat.` : "😿 Curiosity killed the cat.";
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
