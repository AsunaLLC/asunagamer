/**
 * What public CI logs and artifacts must never show: every day not yet live on
 * purrhaps.io (after the production cutoff, packages/core/src/publish.ts).
 *
 * `secrets` are the strings that would give a day away: each puzzle's answer
 * and options (its game's contentKeys), the longer text in its payload, and
 * the day's note and taglines. Anything already public (a released day or a
 * level) is left out. `gameNames` are game ids and titles, which only leak
 * next to an unreleased day's number (`#12 Fat Cat`), never on their own.
 *
 * Used by scripts/redact-log.ts (in workflows) and scripts/check-log-leaks.ts
 * (the guard). Neither ever prints a secret.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseQueuedDay, publishCutoff, scheduleDays } from "../packages/core/src/index";
import { contentDir, levelsDir, loadContentModule, readGames } from "./content-lib";

export interface Unreleased {
  /** The last day live on purrhaps.io; days cutoff+1..last are unreleased. */
  cutoff: number;
  /** The last queued day. */
  last: number;
  /** Strings that give a day away on their own (phrases, notes, rare words), lowercase, longest first. */
  secrets: { text: string; day: number }[];
  /**
   * Single words from a puzzle (answers, options) too common to judge alone:
   * three of the same puzzle close together give it away. Lowercase.
   */
  words: { text: string; puzzle: string; day: number }[];
  /** Game ids and titles, lowercase. */
  gameNames: string[];
}

/** Every string leaf of a JSON value. */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) strings(v, out);
  return out;
}

const norm = (s: string) => s.trim().toLowerCase();

export async function unreleased(now: Date = new Date()): Promise<Unreleased> {
  const cutoff = publishCutoff("production", now) ?? Number.POSITIVE_INFINITY;
  const files = readdirSync(contentDir).filter((f) => f.endsWith(".json")).sort();
  const days = scheduleDays(files.map((f) => parseQueuedDay(JSON.parse(readFileSync(join(contentDir, f), "utf8")), f)));
  const games = readGames();

  const isPublic = new Set<string>();
  for (const day of days.filter((d) => d.puzzleNumber <= cutoff)) for (const s of strings(day)) isPublic.add(norm(s));
  for (const f of readdirSync(levelsDir).filter((x) => x.endsWith(".json"))) {
    for (const s of strings(JSON.parse(readFileSync(join(levelsDir, f), "utf8")))) isPublic.add(norm(s));
  }

  // Words already public on their own (in a released day or a level) say nothing about a future day.
  const publicWords = new Set([...isPublic].flatMap((s) => s.match(/\p{L}[\p{L}\p{N}'-]*/gu) ?? []));

  const found = new Map<string, number>();
  const words = new Map<string, { text: string; puzzle: string; day: number }>();
  const add = (text: string, day: number, puzzle: string) => {
    const key = norm(text);
    if (!key || isPublic.has(key) || found.has(key) || !/\p{L}/u.test(key)) return;
    if (/\s/.test(key) ? key.length >= 6 : key.length >= 12) found.set(key, day);
    else if (key.length >= 3 && !/\s/.test(key) && !publicWords.has(key)) words.set(`${puzzle} ${key}`, { text: key, puzzle, day });
  };
  for (const day of days.filter((d) => d.puzzleNumber > cutoff)) {
    if (day.note) add(day.note, day.puzzleNumber, `#${day.puzzleNumber}`);
    for (const [i, slot] of day.puzzles.entries()) {
      const puzzle = `#${day.puzzleNumber}/${i + 1}`;
      if (slot.tagline) add(slot.tagline, day.puzzleNumber, puzzle);
      for (const s of strings(slot.puzzle)) add(s, day.puzzleNumber, puzzle);
      const game = games.get(slot.game);
      if (!game) continue;
      const mod = await loadContentModule(game);
      const keys = mod.contentKeys(mod.parsePuzzle(slot.puzzle) as never);
      for (const k of [keys.answer, ...keys.options]) add(k, day.puzzleNumber, puzzle);
    }
  }

  const gameNames = [...games.values()].flatMap((g) => [g.id, g.title]).map(norm);
  const secrets = [...found].map(([text, day]) => ({ text, day })).sort((a, b) => b.text.length - a.text.length);
  return { cutoff, last: days.length, secrets, words: [...words.values()], gameNames };
}

/** How close (in characters) three words of one puzzle must be to count. */
const NEAR = 160;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const whole = (alternatives: string[]) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${[...alternatives].sort((a, b) => b.length - a.length).map(escape).join("|") || "(?!)"})(?![\\p{L}\\p{N}])`,
    "giu",
  );

/** A matcher for one line: the unreleased day it gives away, or null. Lines are matched case-insensitively, as whole words. */
export function leakMatcher(u: Unreleased): (line: string) => { day: number; kind: "content" | "games" } | null {
  const strong = whole(u.secrets.map((s) => s.text));
  const dayOf = new Map(u.secrets.map((s) => [s.text, s.day]));
  const weak = whole([...new Set(u.words.map((w) => w.text))]);
  const puzzlesOf = new Map<string, { puzzle: string; day: number }[]>();
  for (const w of u.words) puzzlesOf.set(w.text, [...(puzzlesOf.get(w.text) ?? []), w]);
  return (raw) => {
    // `gh run view --log` lines start "job<TAB>step<TAB>timestamp "; API log files with the timestamp.
    const line = raw.replace(ANSI, "").replace(/^(?:[^\t]*\t){2}/, "").replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /, "");
    const lower = line.toLowerCase();
    for (const m of lower.matchAll(strong)) return { day: dayOf.get(m[0])!, kind: "content" };
    // Three different words of one puzzle close together (a clue or answer
    // list), not scattered across a long line such as a JSON report.
    const seen = new Map<string, { at: number; text: string }[]>();
    for (const m of lower.matchAll(weak)) {
      for (const p of puzzlesOf.get(m[0]) ?? []) {
        const near = (seen.get(p.puzzle) ?? []).filter((x) => m.index - x.at <= NEAR);
        near.push({ at: m.index, text: m[0] });
        seen.set(p.puzzle, near);
        if (new Set(near.map((x) => x.text)).size >= 3) return { day: p.day, kind: "content" };
      }
    }
    if (leaksSchedule(line, u)) return { day: u.cutoff + 1, kind: "games" };
    return null;
  };
}

/** ANSI colour codes, which can sit inside a logged string. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching escape codes is the point
export const ANSI = /\u001b\[[0-9;]*[A-Za-z]/g;

/** `#12` style day mentions in a line, as numbers. */
export function dayMentions(line: string): number[] {
  return [...line.matchAll(/(?<![\w/])#(\d{1,4})\b/g)].map((m) => Number(m[1]));
}

/** Whether a line pairs an unreleased day number with a game name (the schedule). */
export function leaksSchedule(line: string, u: Unreleased): boolean {
  if (!dayMentions(line).some((n) => n > u.cutoff && n <= u.last)) return false;
  const lower = line.toLowerCase();
  return u.gameNames.some((g) => lower.includes(g));
}

const HIDDEN = "[unreleased]";

/**
 * A line safe for a public log: phrases, a puzzle's words and game names next
 * to an unreleased day number are replaced with [unreleased]; if the line still
 * gives a day away, all of it is.
 */
export function lineRedactor(u: Unreleased): (line: string) => string {
  const match = leakMatcher(u);
  const strong = whole(u.secrets.map((s) => s.text));
  const weak = whole([...new Set(u.words.map((w) => w.text))]);
  const games = whole(u.gameNames);
  return (raw) => {
    if (!match(raw)) return raw;
    let line = raw.replace(ANSI, "").replace(strong, HIDDEN).replace(weak, HIDDEN);
    if (leaksSchedule(line, u)) line = line.replace(games, HIDDEN);
    return match(line) ? `${HIDDEN} (a line about a day that isn't live yet)` : line;
  };
}
