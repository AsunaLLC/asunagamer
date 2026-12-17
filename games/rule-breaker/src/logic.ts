/** Pure rules for Rule Breaker. No DOM here, so it is easy to test. */
import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export const SHAPES = ["circle", "triangle", "square"] as const;
export const COLORS = ["purple", "tangerine", "pink"] as const;
export const COUNTS = [1, 2, 3] as const;
export const FILLS = ["solid", "hollow"] as const;

export type Shape = (typeof SHAPES)[number];
export type Color = (typeof COLORS)[number];
export type Count = (typeof COUNTS)[number];
export type Fill = (typeof FILLS)[number];
export type Status = "playing" | "won" | "lost";

export interface Tile {
  shape: Shape;
  color: Color;
  count: Count;
  fill: Fill;
}

/** A rule is data, so content tools can check it without running game code. */
export type Rule =
  | { attr: "shape"; in: Shape[] }
  | { attr: "color"; in: Color[] }
  | { attr: "count"; in: Count[] }
  | { attr: "fill"; in: Fill[] }
  | { all: Rule[] }
  | { any: Rule[] }
  | { not: Rule };

export interface Puzzle {
  rule: Rule;
  /** Plain-words version of the rule, revealed at the end. */
  explanation: string;
  follows: Tile[];
  breaks: Tile[];
  /** The tiles the player must sort. */
  mystery: Tile[];
}

export type Action = { kind: "test"; tile: Tile } | { kind: "sort"; verdicts: boolean[] };

export interface State {
  actions: Action[];
}

export const MYSTERY_COUNT = 6;
const MAX_RULE_DEPTH = 4;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function oneOf<T>(values: readonly T[], v: unknown): v is T {
  return values.includes(v as T);
}

export function isTile(t: unknown): t is Tile {
  return (
    isRecord(t) &&
    oneOf(SHAPES, t.shape) &&
    oneOf(COLORS, t.color) &&
    oneOf(COUNTS, t.count) &&
    oneOf(FILLS, t.fill)
  );
}

const VALUES = { shape: SHAPES, color: COLORS, count: COUNTS, fill: FILLS } as const;

export function isRule(r: unknown, depth = 0): r is Rule {
  if (!isRecord(r) || depth > MAX_RULE_DEPTH) return false;
  if ("attr" in r) {
    const values = VALUES[r.attr as keyof typeof VALUES] as readonly unknown[] | undefined;
    return !!values && Array.isArray(r.in) && r.in.length > 0 && r.in.every((v) => values.includes(v));
  }
  if ("all" in r) return Array.isArray(r.all) && r.all.length > 0 && r.all.every((x) => isRule(x, depth + 1));
  if ("any" in r) return Array.isArray(r.any) && r.any.length > 0 && r.any.every((x) => isRule(x, depth + 1));
  if ("not" in r) return isRule(r.not, depth + 1);
  return false;
}

export function matches(rule: Rule, tile: Tile): boolean {
  if ("all" in rule) return rule.all.every((r) => matches(r, tile));
  if ("any" in rule) return rule.any.some((r) => matches(r, tile));
  if ("not" in rule) return !matches(rule.not, tile);
  return (rule.in as readonly unknown[]).includes(tile[rule.attr]);
}

export function tileKey(t: Tile): string {
  return `${t.count}-${t.color}-${t.fill}-${t.shape}`;
}

/** Every one of the 54 possible tiles. */
export function allTiles(): Tile[] {
  return SHAPES.flatMap((shape) =>
    COLORS.flatMap((color) => COUNTS.flatMap((count) => FILLS.map((fill) => ({ shape, color, count, fill })))),
  );
}

/** Why a puzzle is unusable, or null if it's fine. */
export function puzzleProblem(p: unknown): string | null {
  if (!isRecord(p)) return "puzzle must be an object";
  if (!isRule(p.rule)) return "rule is malformed";
  if (typeof p.explanation !== "string" || !p.explanation.trim() || p.explanation.length > 200) {
    return "explanation is required";
  }
  for (const key of ["follows", "breaks", "mystery"] as const) {
    const list = p[key];
    if (!Array.isArray(list) || !list.every(isTile)) return `${key} must be a list of tiles`;
  }
  const { rule, follows, breaks, mystery } = p as unknown as Puzzle;
  if (follows.length < 1 || follows.length > 4 || breaks.length < 1 || breaks.length > 4) {
    return "follows and breaks need 1 to 4 examples each";
  }
  if (mystery.length !== MYSTERY_COUNT) return `mystery needs exactly ${MYSTERY_COUNT} tiles`;
  if (!follows.every((t) => matches(rule, t))) return "a 'follows' example breaks the rule";
  if (breaks.some((t) => matches(rule, t))) return "a 'breaks' example follows the rule";
  const keys = [...follows, ...breaks, ...mystery].map(tileKey);
  if (new Set(keys).size !== keys.length) return "tiles must all be different";
  const verdicts = mystery.map((t) => matches(rule, t));
  if (verdicts.every(Boolean) || !verdicts.some(Boolean)) return "mystery tiles must include both kinds";
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

/** Tiles the player may not test: the examples (already known) and the mystery tiles (that would give it away). */
export function isTestable(puzzle: Puzzle, state: State, tile: Tile): "ok" | "example" | "mystery" | "tested" {
  const key = tileKey(tile);
  if ([...puzzle.follows, ...puzzle.breaks].some((t) => tileKey(t) === key)) return "example";
  if (puzzle.mystery.some((t) => tileKey(t) === key)) return "mystery";
  if (state.actions.some((a) => a.kind === "test" && tileKey(a.tile) === key)) return "tested";
  return "ok";
}

export function correctCount(puzzle: Puzzle, verdicts: boolean[]): number {
  return puzzle.mystery.filter((t, i) => matches(puzzle.rule, t) === verdicts[i]).length;
}

/**
 * A test or a right sort costs one try; a wrong sort costs three. A sort only
 * says right or wrong, never how many tiles were right, so testing is how you
 * find the rule and guessing by sorting is expensive.
 */
export const WRONG_SORT_COST = 3;

export function isRightSort(puzzle: Puzzle, verdicts: boolean[]): boolean {
  return correctCount(puzzle, verdicts) === MYSTERY_COUNT;
}

export function costOf(puzzle: Puzzle, action: Action): number {
  return action.kind === "sort" && !isRightSort(puzzle, action.verdicts) ? WRONG_SORT_COST : 1;
}

export function triesUsed(state: State, puzzle: Puzzle): number {
  return state.actions.reduce((n, a) => n + costOf(puzzle, a), 0);
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (state.actions.some((a) => a.kind === "sort" && isRightSort(puzzle, a.verdicts))) return "won";
  return triesUsed(state, puzzle) >= maxTries ? "lost" : "playing";
}

/** What the results screen shows: how many tests, each sort's score, and the last sort tile by tile. */
export interface Review {
  tests: number;
  sorts: number[];
  tiles: { truth: boolean; said: boolean | null }[];
}

export function review(state: State, puzzle: Puzzle): Review {
  const sorts = state.actions.flatMap((a) => (a.kind === "sort" ? [a.verdicts] : []));
  const last = sorts.at(-1);
  return {
    tests: state.actions.length - sorts.length,
    sorts: sorts.map((v) => correctCount(puzzle, v)),
    tiles: puzzle.mystery.map((t, i) => ({ truth: matches(puzzle.rule, t), said: last?.[i] ?? null })),
  };
}

/** Spoiler-free card: counts, then every move in order (test, wrong sort, right sort). */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const tests = state.actions.filter((a) => a.kind === "test").length;
  const left = Math.max(0, maxTries - triesUsed(state, puzzle));
  const moves = state.actions.map((a) =>
    a.kind === "test" ? "🔬" : isRightSort(puzzle, a.verdicts) ? SHARE_EMOJI.hit : SHARE_EMOJI.miss,
  );
  return [`🔬 ${plural(tests, "test")} · ${PAW} ${left} left`, moves.join("")].join("\n");
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** A Purrfect cracks the rule on the first sort after at most this many tests. */
export const PERFECT_TESTS = 2;
/** The lowest score a win can earn, so every clear beats every miss. */
export const MIN_WIN_SCORE = 40;

/** Tries for a Purrfect crack: two tests and the sort. */
export const PAR = PERFECT_TESTS + 1;

/**
 * Par scoring. A test or the winning sort uses a try, a wrong sort three; a
 * win within par is 100, minus 10 per try over par, never below 40 (so 10 per
 * extra test, 30 per wrong sort). A loss earns 5 per tile right in the best
 * sort, so at most 25.
 */
export function scoreOf(state: State, puzzle: Puzzle, maxTries: number): { score: number; perfect: boolean } {
  const { sorts } = review(state, puzzle);
  if (statusOf(state, puzzle, maxTries) !== "won") return { score: 5 * Math.max(0, ...sorts), perfect: false };
  const over = Math.max(0, triesUsed(state, puzzle) - PAR);
  return { score: Math.max(MIN_WIN_SCORE, 100 - 10 * over), perfect: over === 0 };
}

/** The headline the host shows: "5 tries · par 3", or "Out of tries". */
export function scoreLabel(state: State, puzzle: Puzzle, maxTries: number): string {
  if (statusOf(state, puzzle, maxTries) !== "won") return OUT_OF_TRIES;
  return parLabel(triesUsed(state, puzzle), ["try", "tries"], PAR);
}

/** Everything the host needs once the puzzle is over. */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): CompleteResult {
  const status = statusOf(state, puzzle, maxTries);
  return {
    outcome: status === "won" ? "won" : "lost",
    tries: Math.max(1, Math.min(maxTries, triesUsed(state, puzzle))),
    shareBody: shareBody(state, puzzle, maxTries),
    scoreLabel: scoreLabel(state, puzzle, maxTries),
    ...scoreOf(state, puzzle, maxTries),
  };
}

export function restoreState(saved: unknown, maxTries: number): State {
  const actions = (saved as State | null)?.actions;
  if (!Array.isArray(actions)) return { actions: [] };
  const clean: Action[] = [];
  for (const a of actions as unknown[]) {
    if (!isRecord(a)) continue;
    if (a.kind === "test" && isTile(a.tile)) clean.push({ kind: "test", tile: a.tile });
    else if (
      a.kind === "sort" &&
      Array.isArray(a.verdicts) &&
      a.verdicts.length === MYSTERY_COUNT &&
      a.verdicts.every((v) => typeof v === "boolean")
    ) {
      clean.push({ kind: "sort", verdicts: a.verdicts });
    }
  }
  return { actions: clean.slice(0, maxTries) };
}
