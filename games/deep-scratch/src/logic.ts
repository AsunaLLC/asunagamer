/** Pure rules for Deep Scratch. No DOM here, so it is easy to test. */
import { grade } from "@purrhaps/play/grade";
import { countLabel } from "@purrhaps/play/labels";
import { SHARE_EMOJI } from "@purrhaps/theme";
import { keyOf, lookup, type Lookup } from "./match";

/** Points for the most-read answer. */
export const MIN_POINTS = 2;
/** Points for a deep cut, one of the least-read answers. */
export const DEEP_POINTS = 20;

export interface Answer {
  name: string;
  /** English Wikipedia pageviews over the puzzle's window. */
  views: number;
  aliases: string[];
}

/** A recognized name that doesn't qualify. */
export interface Other {
  name: string;
  aliases: string[];
  /** Completes "<name> …", e.g. "drives on the right". */
  note: string;
  /** Whether naming it uses a try (a genuine wrong answer). */
  costly: boolean;
}

export interface Puzzle {
  prompt: string;
  /** One line under the prompt, e.g. "UN member states only". */
  detail: string;
  /** How many answers to name. */
  picks: number;
  /** How many of the least-read answers count as deep cuts. */
  deepCuts: number;
  /** Human-readable pageview window, e.g. "Dec 2025 to Nov 2026". */
  period: string;
  /** Where the list comes from, shown in the results review. Defaults to Wikidata. */
  source?: string;
  answers: Answer[];
  others: Other[];
}

export type Pounce = { kind: "hit"; answer: number } | { kind: "wrong"; other: number };

export interface State {
  pounces: Pounce[];
}

export type Status = "playing" | "won" | "lost";

export type Ref = { kind: "answer"; index: number } | { kind: "other"; index: number };

/** What a typed name turned out to be. Only "hit" and "wrong" use a try. */
export type Verdict =
  | { kind: "hit"; answer: number; fuzzy: boolean }
  | { kind: "wrong"; other: number; fuzzy: boolean }
  | { kind: "repeat"; answer: number }
  | { kind: "excluded"; other: number }
  | { kind: "ambiguous"; names: string[] }
  | { kind: "unknown" };

const isString = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === "string");
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function isAnswer(v: unknown): v is Answer {
  return isRecord(v) && isString(v.name) && Number.isSafeInteger(v.views) && (v.views as number) >= 0 && isStringList(v.aliases);
}

function isOther(v: unknown): v is Other {
  return isRecord(v) && isString(v.name) && isStringList(v.aliases) && isString(v.note) && typeof v.costly === "boolean";
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (!isRecord(p)) return false;
  const { prompt, detail, picks, deepCuts, period, source, answers, others } = p;
  if (!isString(prompt) || typeof detail !== "string" || !isString(period)) return false;
  if (source !== undefined && !isString(source)) return false;
  if (!Array.isArray(answers) || !answers.every(isAnswer) || !Array.isArray(others) || !others.every(isOther)) return false;
  if (!Number.isInteger(picks) || (picks as number) < 1 || !Number.isInteger(deepCuts)) return false;
  // Enough deep cuts for a perfect score, and enough ordinary answers to rank.
  return (deepCuts as number) >= (picks as number) && answers.length > (deepCuts as number) + 1;
}

/**
 * Points per answer, in puzzle order. The `deepCuts` least-read answers (ties
 * included) are worth DEEP_POINTS. The rest step up by pageview rank from
 * MIN_POINTS for the most-read to one short of a deep cut.
 */
export function pointsTable(puzzle: Puzzle): number[] {
  const views = puzzle.answers.map((a) => a.views);
  const sorted = [...views].sort((a, b) => b - a);
  const deepLine = sorted[sorted.length - puzzle.deepCuts]!;
  const shallow = sorted.filter((v) => v > deepLine);
  const steps = Math.max(1, shallow.length - 1);
  return views.map((v) => {
    if (v <= deepLine) return DEEP_POINTS;
    const rank = shallow.filter((x) => x > v).length; // ties share a rank
    return MIN_POINTS + Math.round(((DEEP_POINTS - 1 - MIN_POINTS) * rank) / steps);
  });
}

export function isDeep(points: number): boolean {
  return points === DEEP_POINTS;
}

/** Every name and alias, keyed for matching. Answers claim keys first. */
export function buildLookup(puzzle: Puzzle): Lookup<Ref> {
  const table: Lookup<Ref> = new Map();
  const add = (text: string, ref: Ref) => {
    const key = keyOf(text);
    if (key && !table.has(key)) table.set(key, ref);
  };
  puzzle.answers.forEach((a, index) => [a.name, ...a.aliases].forEach((t) => add(t, { kind: "answer", index })));
  puzzle.others.forEach((o, index) => [o.name, ...o.aliases].forEach((t) => add(t, { kind: "other", index })));
  return table;
}

const refName = (puzzle: Puzzle, ref: Ref) =>
  ref.kind === "answer" ? puzzle.answers[ref.index]!.name : puzzle.others[ref.index]!.name;

export function judge(state: State, puzzle: Puzzle, table: Lookup<Ref>, input: string): Verdict {
  const match = lookup(table, input);
  if (match.kind === "none") return { kind: "unknown" };
  if (match.kind === "ambiguous") {
    return { kind: "ambiguous", names: [...new Set(match.refs.map((r) => refName(puzzle, r)))].slice(0, 3) };
  }
  const fuzzy = match.kind === "fuzzy";
  const { ref } = match;
  if (ref.kind === "answer") {
    const named = state.pounces.some((p) => p.kind === "hit" && p.answer === ref.index);
    return named ? { kind: "repeat", answer: ref.index } : { kind: "hit", answer: ref.index, fuzzy };
  }
  const other = puzzle.others[ref.index]!;
  if (!other.costly) return { kind: "excluded", other: ref.index };
  return { kind: "wrong", other: ref.index, fuzzy };
}

/** The pounce a verdict records, if it uses a try. */
export function pounceFor(verdict: Verdict): Pounce | null {
  if (verdict.kind === "hit") return { kind: "hit", answer: verdict.answer };
  if (verdict.kind === "wrong") return { kind: "wrong", other: verdict.other };
  return null;
}

export const hitsOf = (state: State) => state.pounces.flatMap((p) => (p.kind === "hit" ? [p.answer] : []));

/**
 * Every answer named ends it; otherwise it ends when the tries run out, and the answers named so far
 * decide: any answer clears it (typing blind never names one), none is Knocked off.
 */
export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (hitsOf(state).length >= puzzle.picks) return "won";
  if (state.pounces.length < maxTries) return "playing";
  return grade({ score: scoreFor(state, puzzle) }).outcome;
}

/** The 0..100 score: points earned out of the most a puzzle allows, at least 1 for any answer named. */
function scoreFor(state: State, puzzle: Puzzle): number {
  const table = pointsTable(puzzle);
  const earned = hitsOf(state).reduce((sum, i) => sum + (table[i] ?? 0), 0);
  return earned === 0 ? 0 : Math.max(1, Math.round((earned / (puzzle.picks * DEEP_POINTS)) * 100));
}

export interface Summary {
  status: Status;
  found: number;
  earned: number;
  maxPoints: number;
  /** Normalized 0..100. */
  score: number;
  perfect: boolean;
}

export function summarize(state: State, puzzle: Puzzle, maxTries: number): Summary {
  const table = pointsTable(puzzle);
  const hits = hitsOf(state);
  const earned = hits.reduce((sum, i) => sum + (table[i] ?? 0), 0);
  const maxPoints = puzzle.picks * DEEP_POINTS;
  const status = statusOf(state, puzzle, maxTries);
  return {
    status,
    found: hits.length,
    earned,
    maxPoints,
    score: scoreFor(state, puzzle),
    perfect: status === "won" && earned === maxPoints,
  };
}

export function scoreLabel(summary: Summary): string {
  return countLabel(summary.earned, summary.maxPoints, "points");
}

/** Share-card square for one pounce. */
export function shareSquare(pounce: Pounce, points: number[]): string {
  if (pounce.kind === "wrong") return SHARE_EMOJI.miss;
  const p = points[pounce.answer] ?? 0;
  return isDeep(p) ? SHARE_EMOJI.hit : p >= 10 ? SHARE_EMOJI.near : "⬜";
}

/** Spoiler-free: one square per pounce, in order. The host header already carries the score. */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const summary = summarize(state, puzzle, maxTries);
  const points = pointsTable(puzzle);
  const deep = hitsOf(state).filter((i) => isDeep(points[i] ?? 0)).length;
  const wasted = state.pounces.length - hitsOf(state).length;
  const squares = state.pounces.map((p) => shareSquare(p, points)).join("");
  const headline = summary.perfect
    ? "🐾 Five deep cuts. Purrfect dig."
    : `🐾 ${deep} deep ${deep === 1 ? "cut" : "cuts"}, ${wasted} ${wasted === 1 ? "paw" : "paws"} wasted`;
  return `${headline}\n${squares}`;
}

/** Answers the player didn't name, least-read first. */
export function missedDeepCuts(state: State, puzzle: Puzzle, count: number): number[] {
  const named = new Set(hitsOf(state));
  return puzzle.answers
    .map((a, i) => ({ i, views: a.views }))
    .filter(({ i }) => !named.has(i))
    .sort((a, b) => a.views - b.views || puzzle.answers[a.i]!.name.localeCompare(puzzle.answers[b.i]!.name))
    .slice(0, count)
    .map(({ i }) => i);
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const list = isRecord(saved) ? saved.pounces : null;
  if (!Array.isArray(list)) return { pounces: [] };
  const state: State = { pounces: [] };
  for (const p of list as unknown[]) {
    if (statusOf(state, puzzle, maxTries) !== "playing") break;
    if (!isRecord(p)) continue;
    if (p.kind === "hit" && Number.isInteger(p.answer) && puzzle.answers[p.answer as number]) {
      if (!hitsOf(state).includes(p.answer as number)) state.pounces.push({ kind: "hit", answer: p.answer as number });
    } else if (p.kind === "wrong" && Number.isInteger(p.other) && puzzle.others[p.other as number]?.costly) {
      state.pounces.push({ kind: "wrong", other: p.other as number });
    }
  }
  return state;
}

/** Compact pageview count, e.g. 736K or 6.8M. */
export function formatViews(views: number): string {
  if (views >= 999_500) return `${(views / 1_000_000).toFixed(views >= 9_950_000 ? 0 : 1)}M`;
  if (views >= 1_000) return `${Math.round(views / 1_000)}K`;
  return String(views);
}
