/**
 * Sell the Mews: the rules, DOM-free (imported by the game, its tests and `pnpm assemble`).
 *
 * A real company's stock story runs for 24 to 36 months in three chapters.
 * Before each chapter the player reads its dated headlines and picks the ones
 * to act on; each move trades at that month's close, alternating sell, buy
 * back, sell. Three moves for the whole story. The score is how much of the
 * best possible run's money the player ended with, scored above the chance
 * line: what random moves get on this very story, computed exactly.
 */
import type { CompleteResult } from "@purrhaps/sdk";
import { bandScore, grade } from "@purrhaps/play/grade";
import { percentLabel } from "@purrhaps/play/labels";
import { SHARE_EMOJI } from "@purrhaps/theme";

export const CHAPTERS = 3;
/**
 * Rules 2 (stories from 2026-12-29 on, `"rules": 2`): no practical limit, a move
 * on every headline is allowed, so a misread costs only until the next one.
 * Older stories (no `rules`) keep their original three-move budget, so published
 * days and boards in progress score exactly as they did.
 */
export const MAX_MOVES = 15;
export const LEGACY_MAX_MOVES = 3;
export const isLegacy = (p: Puzzle) => p.rules !== 2;
export const maxMoves = (p: Puzzle) => (isLegacy(p) ? LEGACY_MAX_MOVES : MAX_MOVES);
export const START_MONEY = 100;
export const MIN_HEADLINES = 3;
export const MAX_HEADLINES = 5;
export const MIN_MONTHS = 18;
export const MAX_MONTHS = 36;
export const MAX_HEADLINE_CHARS = 60;
/** The share of random-move runs at or below the clear line: the ladder's 90%, plus a margin so sampled runs never dip under it. */
export const CHANCE_SHARE = 0.92;
/** A month whose share price moved less than this either way is a flat month for a move's verdict. */
export const FLAT_BAND = 0.05;
/** Good starts at chance^GOOD_EXP of the best run: a bit closer to the best run than halfway (in money multiples). */
export const GOOD_EXP = 0.42;

export type Tone = "good" | "bad" | "neutral";
export interface Headline {
  /** "YYYY-MM": the month the news broke. A move on it trades at that month's close. */
  month: string;
  text: string;
  /** How the news reads at the time. Never shown as a hint; the quality gate checks most headlines point the way the price went. */
  tone: Tone;
  /** Where the fact comes from (a Wikipedia article or an SEC filing). */
  source: string;
  /** "YYYY-MM-DD", inside `month`: the day the news broke, so it was public by the month-end close it trades at. */
  date?: string;
}
export interface Puzzle {
  company: string;
  /** Consecutive months, "YYYY-MM", MIN_MONTHS..MAX_MONTHS long and split evenly into the chapters. */
  months: string[];
  /** Month-end closing share price, split-adjusted to the story's last month, one per month. */
  close: number[];
  /** CHAPTERS lists of headlines, each inside its chapter's months and in month order. */
  chapters: Headline[][];
  /** Where the prices come from, shown in the review. */
  priceSource: string;
  /** Optional provenance, one https link per month: the filing each close was read from. Never shown. */
  closeSources?: string[];
  /** 2 for stories under the 2026-12-29 rules (no move cap). Absent: the original three-move rules. */
  rules?: 2;
}

/** Played chapters, in order: the indices (within that chapter) of the headlines the player moved on. */
export interface State {
  chapters: number[][];
}

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const TONES: readonly Tone[] = ["good", "bad", "neutral"];

function nextMonth(m: string): string {
  const [y, mm] = m.split("-").map(Number) as [number, number];
  return mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, "0")}`;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.trim() === v && v.length > 0 && v.length <= max;

/** Why a payload isn't a valid puzzle, or null when it is. */
export function puzzleProblem(raw: unknown): string | null {
  if (!isRecord(raw)) return "puzzle must be an object";
  const { company, months, close, chapters, priceSource } = raw;
  if (!isText(company, 40)) return "company must be a short name";
  if (!isText(priceSource, 200)) return "priceSource must be a short note";
  if (!Array.isArray(months) || months.length < MIN_MONTHS || months.length > MAX_MONTHS || months.length % CHAPTERS !== 0) {
    return `months must be ${MIN_MONTHS}..${MAX_MONTHS} long and split evenly into ${CHAPTERS} chapters`;
  }
  for (let i = 0; i < months.length; i++) {
    const m = months[i];
    if (typeof m !== "string" || !MONTH.test(m)) return `months[${i}] must be YYYY-MM`;
    if (i > 0 && m !== nextMonth(months[i - 1] as string)) return `months[${i}] must follow ${String(months[i - 1])}`;
  }
  if (!Array.isArray(close) || close.length !== months.length) return "close must have one price per month";
  if (!close.every((c) => typeof c === "number" && Number.isFinite(c) && c > 0)) return "close prices must be positive numbers";
  if (raw.rules !== undefined && raw.rules !== 2) return "rules must be 2 when set";
  if (raw.closeSources !== undefined) {
    const cs = raw.closeSources;
    if (!Array.isArray(cs) || cs.length !== months.length || !cs.every((u) => isText(u, 300) && u.startsWith("https://"))) {
      return "closeSources must be one https link per month";
    }
  }
  if (!Array.isArray(chapters) || chapters.length !== CHAPTERS) return `chapters must hold ${CHAPTERS} lists of headlines`;
  const span = months.length / CHAPTERS;
  const texts = new Set<string>();
  for (let c = 0; c < CHAPTERS; c++) {
    const list = chapters[c];
    if (!Array.isArray(list) || list.length < MIN_HEADLINES || list.length > MAX_HEADLINES) {
      return `chapter ${c + 1} must have ${MIN_HEADLINES} to ${MAX_HEADLINES} headlines`;
    }
    let last = -1;
    for (const [i, h] of list.entries()) {
      const where = `chapter ${c + 1} headline ${i + 1}`;
      if (!isRecord(h)) return `${where} must be an object`;
      if (!isText(h.text, MAX_HEADLINE_CHARS)) return `${where} text must be 1..${MAX_HEADLINE_CHARS} characters`;
      if (texts.has(h.text)) return `${where} repeats a headline`;
      texts.add(h.text);
      if (!TONES.includes(h.tone as Tone)) return `${where} tone must be good, bad or neutral`;
      if (!isText(h.source, 300) || !h.source.startsWith("https://")) return `${where} needs an https source`;
      const m = months.indexOf(h.month);
      if (m < 0) return `${where} month must be one of the story's months`;
      if (h.date !== undefined && (typeof h.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(h.date) || h.date.slice(0, 7) !== h.month)) {
        return `${where} date must be YYYY-MM-DD inside its month`;
      }
      if (m < c * span || m >= (c + 1) * span) return `${where} must fall inside chapter ${c + 1}`;
      if (m === 0 || m === months.length - 1) return `${where} can't be the story's first or last month`;
      if (m <= last) return `${where} must come after the one before it`;
      last = m;
    }
  }
  return null;
}

export const isValidPuzzle = (raw: unknown): raw is Puzzle => puzzleProblem(raw) === null;

/** The story month of every headline, chapter by chapter. */
export function headlineMonths(p: Puzzle): number[][] {
  return p.chapters.map((list) => list.map((h) => p.months.indexOf(h.month)));
}

/** The months the player has moved on so far, in order. */
export function planOf(state: State, p: Puzzle): number[] {
  const months = headlineMonths(p);
  return state.chapters.flatMap((picks, c) => picks.map((i) => months[c]![i]!));
}

/**
 * Money at the end of each month for a plan of move months. You start holding
 * START_MONEY of stock at the first close; a move at month m trades at m's
 * close, so m's own move still counts toward the money before it.
 */
export function moneySeries(p: Puzzle, plan: readonly number[]): number[] {
  const moves = new Set(plan);
  const out = [START_MONEY];
  let money = START_MONEY;
  let holding = true;
  for (let m = 1; m < p.close.length; m++) {
    if (holding) money *= p.close[m]! / p.close[m - 1]!;
    out.push(money);
    if (moves.has(m)) holding = !holding;
  }
  return out;
}

export const finalMoney = (p: Puzzle, plan: readonly number[]) => moneySeries(p, plan).at(-1)!;

/** Whether the player holds the stock through month m's close (before any move at m). */
export function holdingAt(plan: readonly number[], m: number): boolean {
  return plan.filter((x) => x < m).length % 2 === 0;
}

/** Share of the best run's money, 0..100, rounded down so 100 means the best run itself. */
export function percentOf(money: number, best: number): number {
  return Math.max(0, Math.min(100, Math.floor((100 * money) / best + 1e-9)));
}

export interface Analysis {
  best: number;
  bestPlan: number[];
  hold: number;
  holdPercent: number;
  /** What random moves get: at or below it is Knocked off. */
  chancePercent: number;
  /** Where Good starts. */
  goodPercent: number;
}

/**
 * Every plan the random player can make, with its chance: each chapter it
 * picks how many of its remaining moves to use (each count equally likely),
 * then which headlines (each set equally likely).
 */
export function randomPlans(p: Puzzle): { plan: number[]; weight: number }[] {
  const months = headlineMonths(p);
  const out: { plan: number[]; weight: number }[] = [];
  const walk = (c: number, left: number, plan: number[], weight: number) => {
    if (c === CHAPTERS) return void out.push({ plan, weight });
    const list = months[c]!;
    const most = Math.min(left, list.length);
    for (let k = 0; k <= most; k++) {
      const sets = subsets(list, k);
      for (const s of sets) walk(c + 1, left - k, [...plan, ...s], weight / (most + 1) / sets.length);
    }
  };
  walk(0, maxMoves(p), [], 1);
  return out;
}

function subsets<T>(xs: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (xs.length < k) return [];
  const [first, ...rest] = xs as [T, ...T[]];
  return [...subsets(rest, k - 1).map((s) => [first, ...s]), ...subsets(rest, k)];
}

/** Every legal plan: up to maxMoves(p) headline months, in order. */
export function allPlans(p: Puzzle): number[][] {
  const flat = headlineMonths(p).flat();
  const out: number[][] = [];
  for (let k = 0; k <= maxMoves(p); k++) out.push(...subsets(flat, k));
  return out;
}

const cache = new WeakMap<Puzzle, Analysis>();

/** The best run, holding, and the chance line for a puzzle (exact, no sampling). */
export function analyse(p: Puzzle): Analysis {
  const hit = cache.get(p);
  if (hit) return hit;
  let best = -Infinity;
  let bestPlan: number[] = [];
  for (const plan of allPlans(p)) {
    const money = finalMoney(p, plan);
    if (money > best + 1e-9 || (Math.abs(money - best) <= 1e-9 && plan.length < bestPlan.length)) {
      best = money;
      bestPlan = plan;
    }
  }
  const hold = finalMoney(p, []);
  const holdPercent = percentOf(hold, best);
  const runs = randomPlans(p)
    .map(({ plan, weight }) => ({ pct: percentOf(finalMoney(p, plan), best), weight }))
    .sort((a, b) => a.pct - b.pct);
  let seen = 0;
  let line = 0;
  for (const r of runs) {
    seen += r.weight;
    line = r.pct;
    if (seen >= CHANCE_SHARE - 1e-9) break;
  }
  const chancePercent = Math.min(99, Math.max(line, holdPercent));
  const goodPercent = Math.min(99, Math.max(chancePercent + 1, Math.round(100 * (chancePercent / 100) ** GOOD_EXP)));
  const out: Analysis = { best, bestPlan, hold, holdPercent, chancePercent, goodPercent };
  cache.set(p, out);
  return out;
}

/** The score for a share of the best run: 0 at or below the chance line, 60 at Good, 100 for the best run. */
export function scoreFor(percent: number, a: Analysis): number {
  return bandScore(percent, a.chancePercent, a.goodPercent, 100);
}

/** Play the next chapter with these headline picks (indices in that chapter). Null if not allowed. */
export function playChapter(state: State, p: Puzzle, picks: readonly number[]): State | null {
  const c = state.chapters.length;
  if (c >= CHAPTERS) return null;
  const list = p.chapters[c]!;
  const sorted = [...new Set(picks)].sort((a, b) => a - b);
  if (sorted.length !== picks.length) return null;
  if (sorted.some((i) => !Number.isInteger(i) || i < 0 || i >= list.length)) return null;
  if (movesUsed(state) + sorted.length > maxMoves(p)) return null;
  return { chapters: [...state.chapters.map((x) => [...x]), sorted] };
}

export const movesUsed = (state: State) => state.chapters.reduce((n, c) => n + c.length, 0);
export const movesLeft = (state: State, p: Puzzle) => maxMoves(p) - movesUsed(state);
export const isFinished = (state: State) => state.chapters.length >= CHAPTERS;

/** The last month whose price the player has seen: the end of the last played chapter (or the start). */
export function revealedThrough(state: State, p: Puzzle): number {
  const span = p.months.length / CHAPTERS;
  return state.chapters.length === 0 ? 0 : Math.min(p.months.length, state.chapters.length * span) - 1;
}

/** Sanitize saved state: keep only chapters that replay legally. */
export function restoreState(saved: unknown, p: Puzzle): State {
  let state: State = { chapters: [] };
  if (!isRecord(saved) || !Array.isArray(saved.chapters)) return state;
  for (const picks of saved.chapters.slice(0, CHAPTERS)) {
    if (!Array.isArray(picks) || !picks.every((x) => typeof x === "number")) break;
    const next = playChapter(state, p, picks as number[]);
    if (!next) break;
    state = next;
  }
  return state;
}

export type MoveVerdict = "right" | "close" | "wrong";
export interface MoveReview {
  month: number;
  kind: "sell" | "buy";
  /** Price at the move, and where it went by the next move (or the end). */
  price: number;
  until: number;
  untilPrice: number;
  verdict: MoveVerdict;
}

/** Each move judged on what the price did until the next move: a sell is right if it then fell. */
export function reviewMoves(p: Puzzle, plan: readonly number[]): MoveReview[] {
  return plan.map((m, i) => {
    const until = plan[i + 1] ?? p.close.length - 1;
    const price = p.close[m]!;
    const untilPrice = p.close[until]!;
    const kind = i % 2 === 0 ? "sell" : "buy";
    const change = untilPrice / price - 1;
    const gained = kind === "sell" ? -change : change;
    const verdict: MoveVerdict = Math.abs(change) < FLAT_BAND ? "close" : gained > 0 ? "right" : "wrong";
    return { month: m, kind, price, until, untilPrice, verdict };
  });
}

export interface Summary {
  plan: number[];
  money: number;
  percent: number;
  score: number;
  analysis: Analysis;
}

export function summaryOf(state: State, p: Puzzle): Summary {
  const plan = planOf(state, p);
  const analysis = analyse(p);
  const money = finalMoney(p, plan);
  const percent = percentOf(money, analysis.best);
  return { plan, money, percent, score: scoreFor(percent, analysis), analysis };
}

/** Spoiler-free: one square per move (right, flat, wrong, unused), no company, dates or prices. */
export function shareBody(s: Summary, p: Puzzle): string {
  const marks: string[] = reviewMoves(p, s.plan).map((r) => (r.verdict === "right" ? SHARE_EMOJI.hit : r.verdict === "close" ? SHARE_EMOJI.near : "🟥"));
  if (isLegacy(p)) while (marks.length < LEGACY_MAX_MOVES) marks.push(SHARE_EMOJI.miss);
  else if (marks.length === 0) marks.push(SHARE_EMOJI.miss);
  const line = s.percent === 100 ? "Caught the whole run. 🐾" : `Caught ${s.percent}% of the best run 🐾`;
  return `📉📈 ${marks.join("")}\n${line}`;
}

export function resultOf(state: State, p: Puzzle): CompleteResult | null {
  if (!isFinished(state)) return null;
  const s = summaryOf(state, p);
  return {
    ...grade({ score: s.score, perfect: s.percent === 100 }),
    tries: CHAPTERS,
    scoreLabel: percentLabel(s.percent, "of best run"),
    shareBody: shareBody(s, p),
  };
}

/** "Sep 2001" */
export function monthName(month: string): string {
  const [y, m] = month.split("-");
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[Number(m) - 1] ?? ""} ${y}`;
}

/** "$27.50", "$190", "$8.56" */
export function dollars(n: number): string {
  if (n >= 100) return `$${Math.round(n).toLocaleString("en-US")}`;
  return `$${n.toFixed(2)}`;
}
