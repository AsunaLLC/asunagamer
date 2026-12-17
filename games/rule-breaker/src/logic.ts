/** Pure rules for Rule Breaker. No DOM here, so it is easy to test. */
import { countLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { SHARE_EMOJI } from "@purrhaps/theme";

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

/** Tests allowed before the sort: every paw but the last, which is the sort. */
export const testsAllowed = (maxTries: number): number => Math.max(0, maxTries - 1);
export const testsUsed = (state: State): number => state.actions.filter((a) => a.kind === "test").length;

/**
 * Tiles the player may not test: the examples (already known) and the mystery
 * tiles (that would give it away). Pass `maxTries` to also stop at the test limit.
 */
export function isTestable(puzzle: Puzzle, state: State, tile: Tile, maxTries = Infinity): "ok" | "example" | "mystery" | "tested" | "paws" {
  if (testsUsed(state) >= testsAllowed(maxTries)) return "paws";
  const key = tileKey(tile);
  if ([...puzzle.follows, ...puzzle.breaks].some((t) => tileKey(t) === key)) return "example";
  if (puzzle.mystery.some((t) => tileKey(t) === key)) return "mystery";
  if (state.actions.some((a) => a.kind === "test" && tileKey(a.tile) === key)) return "tested";
  return "ok";
}

export function correctCount(puzzle: Puzzle, verdicts: boolean[]): number {
  return puzzle.mystery.filter((t, i) => matches(puzzle.rule, t) === verdicts[i]).length;
}

/** Tiles right in the sort to pass: one slip is forgiven, a Purrfect needs all six. */
export const PASS_AT = MYSTERY_COUNT - 1;

/** Every action costs one paw: up to maxTries - 1 tests, then the one sort. */
export function pawsSpent(state: State, _puzzle?: Puzzle): number {
  return state.actions.length;
}

/** The first sort ends the game: at least PASS_AT tiles right wins. */
export function statusOf(state: State, puzzle: Puzzle, _maxTries?: number): Status {
  const sorted = state.actions.find((a) => a.kind === "sort");
  if (!sorted) return "playing";
  return correctCount(puzzle, sorted.verdicts) >= PASS_AT ? "won" : "lost";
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

export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const tests = testsUsed(state);
  const lines = [`🔬 ${tests}/${testsAllowed(maxTries)} tests`];
  for (const a of state.actions) {
    if (a.kind !== "sort") continue;
    const right = correctCount(puzzle, a.verdicts);
    lines.push(SHARE_EMOJI.hit.repeat(right) + SHARE_EMOJI.miss.repeat(MYSTERY_COUNT - right));
  }
  return lines.join("\n");
}


/**
 * Partial credit from the one sort: six right is 100, five is 75 (one slip
 * passes as Good); under the pass line, 5 per tile, so at most 20.
 */
export function scoreFor(right: number): number {
  return right >= MYSTERY_COUNT ? 100 : right >= PASS_AT ? 75 : 5 * right;
}

export function scoreOf(state: State, puzzle: Puzzle, _maxTries?: number): { score: number; perfect: boolean } {
  const right = Math.max(0, ...review(state, puzzle).sorts);
  return { score: scoreFor(right), perfect: right === MYSTERY_COUNT };
}

/** The headline the host shows: "5/6 tiles". */
export function scoreLabel(state: State, puzzle: Puzzle, _maxTries?: number): string {
  return countLabel(Math.max(0, ...review(state, puzzle).sorts), MYSTERY_COUNT, "tiles");
}

/** Everything the host needs once the puzzle is over. */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): CompleteResult {
  const status = statusOf(state, puzzle, maxTries);
  return {
    outcome: status === "won" ? "won" : "lost",
    tries: Math.max(1, Math.min(maxTries, pawsSpent(state))),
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
  // Keep tests up to the limit, and stop at the one sort.
  const kept: Action[] = [];
  for (const a of clean) {
    if (a.kind === "test" && kept.length >= testsAllowed(maxTries)) continue;
    kept.push(a);
    if (a.kind === "sort") break;
  }
  return { actions: kept };
}
