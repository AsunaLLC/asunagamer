/**
 * Mewlingual's rules. DOM-free.
 *
 * Four English lines to translate into Mewtex's made-up language by putting tiles in
 * order. Check marks each line only right or wrong. Every line gets up to three checks
 * (one Check checks every line not yet right): right on the first check scores 3,
 * the second 2, the third 1. Any point clears it (random tiles never get a line right),
 * 6 of 12 is Good and 12 is Purrfect (`bandScore`).
 */
import type { CompleteResult } from "@purrhaps/sdk";
import { bandScore, grade } from "@purrhaps/play/grade";
import { countLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import { catTokens, type Puzzle, puzzleProblem, TARGET_COUNT, trayTiles } from "./language";

export * from "./language";

export const CHECKS = 3;
export const POINTS_PER_LINE = 3;
export const MAX_POINTS = TARGET_COUNT * POINTS_PER_LINE;
/** Random tiles never get a line right, so the chance line is 0 points: any line right clears it. */
export const CHANCE_POINTS = 0;
/** Half the points, the old pass mark: Good (60). */
export const GOOD_POINTS = 6;
/** A line holds at most this many tiles (a long answer is about 10). */
export const MAX_LINE = 16;

export interface State {
  /** The lines being built, one per target. */
  lines: string[][];
  /** Every check: the lines as they were checked. */
  checks: string[][][];
}

export type Status = "playing" | "won" | "lost";

export const isValidPuzzle = (raw: unknown): raw is Puzzle => puzzleProblem(raw) === null;

export function newState(): State {
  return { lines: Array.from({ length: TARGET_COUNT }, () => []), checks: [] };
}

export const answerOf = (p: Puzzle, target: number) => catTokens(p.grammar, p.targets[target]!);
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
export const isRight = (p: Puzzle, target: number, line: readonly string[]) => same(line, answerOf(p, target));

/** The check (0-based) that got a target right, or null. */
export function solvedAt(p: Puzzle, s: State, target: number): number | null {
  const i = s.checks.findIndex((c) => isRight(p, target, c[target] ?? []));
  return i < 0 ? null : i;
}

export const isSolved = (p: Puzzle, s: State, target: number) => solvedAt(p, s, target) !== null;

/** Points for one line: 3, 2 or 1 by the check that got it right, 0 if never. */
export function linePoints(p: Puzzle, s: State, target: number): number {
  const at = solvedAt(p, s, target);
  return at === null ? 0 : POINTS_PER_LINE - at;
}

export function points(p: Puzzle, s: State): number {
  let total = 0;
  for (let t = 0; t < TARGET_COUNT; t++) total += linePoints(p, s, t);
  return total;
}

/** The 0..100 score: 0 at the chance line (no line right), 60 at 6 points, 100 at 12. */
export const scoreOf = (p: Puzzle, s: State) => bandScore(points(p, s), CHANCE_POINTS, GOOD_POINTS, MAX_POINTS);

export function statusOf(p: Puzzle, s: State, maxTries = CHECKS): Status {
  const allRight = p.targets.every((_, t) => isSolved(p, s, t));
  if (!allRight && s.checks.length < maxTries) return "playing";
  return grade({ score: scoreOf(p, s) }).outcome;
}

/** Can this line still change? Not once it is right or the game is over. */
export const isOpen = (p: Puzzle, s: State, target: number, maxTries = CHECKS) =>
  statusOf(p, s, maxTries) === "playing" && !isSolved(p, s, target);

/** Why Check can't run now, or null. */
export function checkBlocker(p: Puzzle, s: State, maxTries = CHECKS): "over" | "empty" | "unchanged" | null {
  if (statusOf(p, s, maxTries) !== "playing") return "over";
  const open = p.targets.map((_, t) => t).filter((t) => !isSolved(p, s, t));
  if (open.some((t) => s.lines[t]!.length === 0)) return "empty";
  const last = s.checks.at(-1);
  if (last && open.every((t) => same(s.lines[t]!, last[t] ?? []))) return "unchanged";
  return null;
}

/** Spend a check on every line not yet right. */
export function check(p: Puzzle, s: State, maxTries = CHECKS): State {
  if (checkBlocker(p, s, maxTries) !== null) return s;
  return { lines: s.lines.map((l) => [...l]), checks: [...s.checks, s.lines.map((l) => [...l])] };
}

// ---------------------------------------------------------------- editing lines (free)

const withLine = (s: State, target: number, line: string[]): State => ({
  ...s,
  lines: s.lines.map((l, i) => (i === target ? line : l)),
});

/** Put a tray tile into a line before position `at` (the end when `at` is past it). */
export function insertTile(p: Puzzle, s: State, target: number, at: number, tile: string, maxTries = CHECKS): State {
  const line = s.lines[target];
  if (!line || !isOpen(p, s, target, maxTries) || !trayTiles(p).includes(tile) || line.length >= MAX_LINE) return s;
  const next = [...line];
  next.splice(Math.max(0, Math.min(at, line.length)), 0, tile);
  return withLine(s, target, next);
}

/** Take a tile out of a line. */
export function removeTile(p: Puzzle, s: State, target: number, index: number, maxTries = CHECKS): State {
  const line = s.lines[target];
  if (!line || !isOpen(p, s, target, maxTries) || index < 0 || index >= line.length) return s;
  return withLine(s, target, line.filter((_, i) => i !== index));
}

/** Move a placed tile to before position `at` of a line (the same line or another open one). */
export function moveTile(p: Puzzle, s: State, from: number, index: number, to: number, at: number, maxTries = CHECKS): State {
  const tile = s.lines[from]?.[index];
  if (tile === undefined || !isOpen(p, s, from, maxTries) || !isOpen(p, s, to, maxTries)) return s;
  if (from === to) {
    const line = [...s.lines[from]!];
    line.splice(index, 1);
    line.splice(Math.max(0, Math.min(at > index ? at - 1 : at, line.length)), 0, tile);
    return withLine(s, from, line);
  }
  if (s.lines[to]!.length >= MAX_LINE) return s;
  return insertTile(p, removeTile(p, s, from, index, maxTries), to, at, tile, maxTries);
}

export function clearLine(p: Puzzle, s: State, target: number, maxTries = CHECKS): State {
  return isOpen(p, s, target, maxTries) ? withLine(s, target, []) : s;
}

/** Saved state from the host, sanitized: never trust it. */
export function restoreState(saved: unknown, p: Puzzle, maxTries = CHECKS): State {
  const tiles = new Set(trayTiles(p));
  const line = (x: unknown): string[] =>
    Array.isArray(x) ? x.filter((t): t is string => typeof t === "string" && tiles.has(t)).slice(0, MAX_LINE) : [];
  const lines = (x: unknown): string[][] => Array.from({ length: TARGET_COUNT }, (_, i) => line(Array.isArray(x) ? x[i] : null));
  const raw = typeof saved === "object" && saved !== null ? (saved as Record<string, unknown>) : {};
  const checks = Array.isArray(raw.checks) ? raw.checks.slice(0, maxTries).map(lines) : [];
  return { lines: lines(raw.lines), checks };
}

// ---------------------------------------------------------------- result

/** Per line, per check: right or wrong (only the checks it took part in). */
export function marks(p: Puzzle, s: State): boolean[][] {
  return p.targets.map((_, t) => {
    const at = solvedAt(p, s, t);
    const used = at === null ? s.checks.length : at + 1;
    return s.checks.slice(0, used).map((c) => isRight(p, t, c[t] ?? []));
  });
}

export function shareBody(p: Puzzle, s: State): string {
  const rows = marks(p, s).map((row) => row.map((ok) => (ok ? SHARE_EMOJI.hit : SHARE_EMOJI.miss)).join(""));
  const pts = points(p, s);
  const line = pts === MAX_POINTS ? "Fluent in cat. Mewtex is furious." : pts >= GOOD_POINTS ? "Mewtex's secret language, cracked." : pts > CHANCE_POINTS ? "A few words of cat, and Mewtex is nervous." : "Mewtex's grammar won this round.";
  return `${rows.join("\n")}\n${PAW} ${line}`;
}

export function resultOf(p: Puzzle, s: State, maxTries = CHECKS): CompleteResult | null {
  if (statusOf(p, s, maxTries) === "playing") return null;
  const pts = points(p, s);
  return {
    ...grade({ score: scoreOf(p, s), perfect: pts === MAX_POINTS }),
    tries: Math.max(1, s.checks.length),
    scoreLabel: countLabel(pts, MAX_POINTS, "points"),
    shareBody: shareBody(p, s),
  };
}
