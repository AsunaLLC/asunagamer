/**
 * Tallywhisker's rules, DOM-free. Eight real things with secret sizes; put
 * some on the stack so their total lands within 2% of the target. Changing
 * the stack is free. Measure costs a try and shows only the stack's total.
 */
import type { CompleteResult } from "@purrhaps/sdk";
import { grade, solveScore } from "@purrhaps/play/grade";
import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export const CARD_COUNT = 8;
/** A measured stack wins when its total is within this share of the target. */
export const TOLERANCE = 0.02;
/** Units a puzzle may use: lengths and distances, so things stack or line up. */
export const UNITS = ["mm", "cm", "m", "km"] as const;
export type Unit = (typeof UNITS)[number];
/** Every stack: each of the 8 cards on or off, minus the empty one. */
export const ALL_STACKS = (1 << CARD_COUNT) - 1;
/** How many stacks may hit the target band: at least one, and few enough that luck can't find them. */
export const MAX_HITS = 2;
/** Cards whose size is printed from the start. The other five are secret. */
export const SHOWN_COUNT = 3;
/** Every winning stack needs at least this many secret cards, so knowing the shown ones isn't enough. */
export const MIN_SECRET_IN_HIT = 2;

export interface Thing {
  /** "Eiffel Tower" */
  label: string;
  /** What exactly is measured, e.g. "to the tip", "wingspan". */
  detail: string;
  /** Canonical value in the puzzle's unit. */
  value: number;
  /** Where the number comes from, shown in the review. */
  source: string;
}

export interface Card extends Thing {
  /** The value is printed on the card from the start (the familiar ones). The rest stay secret. */
  shown: boolean;
}

export interface Puzzle {
  /** Mewtex's ask, e.g. "Stack towers to match the Burj Khalifa." */
  prompt: string;
  unit: Unit;
  target: Thing;
  cards: Card[];
}

/** A stack is a bitmask over the cards: bit i set means card i is on it. */
export type Stack = number;

export interface State {
  /** Every measured stack, in order. */
  measures: Stack[];
}

export type Status = "playing" | "won" | "lost";

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isText = (x: unknown, max: number): x is string => typeof x === "string" && x.trim().length > 0 && x.length <= max;

function thingProblem(t: unknown, where: string): string | null {
  if (!isRecord(t)) return `${where} must be an object`;
  if (!isText(t.label, 40)) return `${where}.label must be 1-40 characters`;
  if (!isText(t.detail, 40)) return `${where}.detail must be 1-40 characters`;
  if (!isText(t.source, 120)) return `${where}.source must be 1-120 characters`;
  if (typeof t.value !== "number" || !Number.isFinite(t.value) || t.value <= 0) return `${where}.value must be a positive number`;
  return null;
}

export function stackTotal(puzzle: Puzzle, stack: Stack): number {
  let total = 0;
  for (let i = 0; i < CARD_COUNT; i++) if (stack & (1 << i)) total += puzzle.cards[i]!.value;
  return total;
}

/** Signed miss as a share of the target: +0.05 is 5% over. */
export function offBy(puzzle: Puzzle, total: number): number {
  return (total - puzzle.target.value) / puzzle.target.value;
}

export function isHit(puzzle: Puzzle, stack: Stack): boolean {
  // A hair of slack so a total that is exactly 2% off still counts after floating-point sums.
  return Math.abs(offBy(puzzle, stackTotal(puzzle, stack))) <= TOLERANCE + 1e-9;
}

/** Every stack that lands in the band. */
export function hits(puzzle: Puzzle): Stack[] {
  const out: Stack[] = [];
  for (let s = 1; s <= ALL_STACKS; s++) if (isHit(puzzle, s)) out.push(s);
  return out;
}

export function size(stack: Stack): number {
  let n = 0;
  for (let s = stack; s; s &= s - 1) n++;
  return n;
}

/** How many secret (not shown) cards a stack uses. */
export function secretsIn(puzzle: Puzzle, stack: Stack): number {
  return cardsOf(stack).filter((i) => !puzzle.cards[i]!.shown).length;
}

export function cardsOf(stack: Stack): number[] {
  const out: number[] = [];
  for (let i = 0; i < CARD_COUNT; i++) if (stack & (1 << i)) out.push(i);
  return out;
}

/** Why a payload can't be played, or null when it can. */
export function puzzleProblem(p: unknown): string | null {
  if (!isRecord(p)) return "puzzle must be an object";
  if (!isText(p.prompt, 100)) return "prompt must be 1-100 characters";
  if (!UNITS.includes(p.unit as Unit)) return `unit must be one of ${UNITS.join(", ")}`;
  const target = thingProblem(p.target, "target");
  if (target) return target;
  if (!Array.isArray(p.cards) || p.cards.length !== CARD_COUNT) return `cards must hold exactly ${CARD_COUNT} things`;
  for (const [i, c] of p.cards.entries()) {
    const problem = thingProblem(c, `cards[${i}]`);
    if (problem) return problem;
    if (typeof (c as { shown?: unknown }).shown !== "boolean") return `cards[${i}].shown must be true or false`;
  }
  const puzzle = p as unknown as Puzzle;
  const labels = new Set([puzzle.target.label, ...puzzle.cards.map((c) => c.label)].map((l) => l.trim().toLowerCase()));
  if (labels.size !== CARD_COUNT + 1) return "the target and the cards must all have different labels";
  const found = hits(puzzle);
  if (found.length === 0) return "no stack lands within 2% of the target";
  if (found.length > MAX_HITS) return `${found.length} stacks land within 2% of the target; at most ${MAX_HITS} may`;
  if (found.some((s) => size(s) < 2)) return "a single card matches the target; a winning stack must need at least two";
  if (puzzle.cards.filter((c) => c.shown).length !== SHOWN_COUNT) return `exactly ${SHOWN_COUNT} cards must be shown`;
  if (found.some((s) => secretsIn(puzzle, s) < MIN_SECRET_IN_HIT)) {
    return `every winning stack must use at least ${MIN_SECRET_IN_HIT} secret cards`;
  }
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (state.measures.some((s) => isHit(puzzle, s))) return "won";
  return state.measures.length >= maxTries ? "lost" : "playing";
}

/** Can this stack be measured now? */
export function measurable(state: State, stack: Stack): "ok" | "empty" | "measured" {
  if (stack === 0) return "empty";
  return state.measures.includes(stack) ? "measured" : "ok";
}

/** Measure a stack: a new state with it recorded (the input is never changed). */
export function measure(state: State, stack: Stack): State {
  return { measures: [...state.measures, stack] };
}

/** Measures for a Purrfect: you can rarely know enough to land the first stack, so two. */
export const PAR = 2;
/**
 * Par scoring: a win within par is 100 (Purrfect), then down evenly to 40 at
 * the last try (80, 60, 40: `solveScore`). A miss scores 0, however close it
 * came: random stacks almost never land in the band, so any hit clears it.
 */
export function scoreOf(state: State, puzzle: Puzzle, maxTries: number): { score: number; perfect: boolean } {
  const won = statusOf(state, puzzle, maxTries) === "won";
  const score = solveScore(won, state.measures.length, PAR, maxTries);
  return { score, perfect: won && state.measures.length <= PAR };
}

/** The headline the host shows: "3 measures · par 2", or "Out of tries". */
export function scoreLabel(state: State, puzzle: Puzzle, maxTries: number): string {
  if (statusOf(state, puzzle, maxTries) !== "won") return OUT_OF_TRIES;
  return parLabel(state.measures.length, ["measure", "measures"], PAR);
}

/** How a measure reads: within the band, or how far over or under, in whole percent. */
export function verdictOf(puzzle: Puzzle, stack: Stack): { kind: "hit" | "over" | "under"; percent: number } {
  const off = offBy(puzzle, stackTotal(puzzle, stack));
  if (isHit(puzzle, stack)) return { kind: "hit", percent: Math.round(Math.abs(off) * 1000) / 10 };
  // Round away from the band so "2% over" never shows for a miss.
  const percent = Math.max(3, Math.round(Math.abs(off) * 100));
  return { kind: off > 0 ? "over" : "under", percent };
}

/** One row per measure: a mark and how far off it was. No names, no numbers in units. */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const rows = state.measures.map((s) => {
    const v = verdictOf(puzzle, s);
    if (v.kind === "hit") return `${SHARE_EMOJI.hit} on target`;
    const mark = v.percent <= 10 ? SHARE_EMOJI.near : SHARE_EMOJI.miss;
    return `${mark} ${v.percent}% ${v.kind}`;
  });
  const won = statusOf(state, puzzle, maxTries) === "won";
  const head = won ? `${PAW} Matched it with ${size(state.measures.at(-1)!)} things` : `${PAW} The stack never matched`;
  return [head, ...rows].join("\n");
}

/** Everything the host needs once the puzzle is over. */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): CompleteResult {
  return {
    ...grade(scoreOf(state, puzzle, maxTries)),
    tries: Math.max(1, Math.min(maxTries, state.measures.length)),
    shareBody: shareBody(state, puzzle, maxTries),
    scoreLabel: scoreLabel(state, puzzle, maxTries),
  };
}

/** Saved state is untrusted: keep only real, distinct stacks, and nothing after a win. */
export function restoreState(saved: unknown, maxTries: number, puzzle?: Puzzle): State {
  const raw = isRecord(saved) ? saved.measures : null;
  if (!Array.isArray(raw)) return { measures: [] };
  const measures: Stack[] = [];
  for (const s of raw as unknown[]) {
    if (measures.length >= maxTries) break;
    if (typeof s !== "number" || !Number.isInteger(s) || s < 1 || s > ALL_STACKS || measures.includes(s)) continue;
    measures.push(s);
    if (puzzle && isHit(puzzle, s)) break;
  }
  return { measures };
}
