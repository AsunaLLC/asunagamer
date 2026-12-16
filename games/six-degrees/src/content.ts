/**
 * Six Degrees' daily payload: a cast list of movies with featured actors, a
 * starting movie and a goal. DOM-free: `pnpm assemble` and the mewtex-daily
 * skill import it too.
 */
import type { ContentKeys } from "@purrhaps/core";

export interface Puzzle {
  /** The movie the trail starts from. */
  start: string;
  /** The movie to reach. */
  goal: string;
  /** Movie → featured actors. Every pairing must be a real credit. */
  cast: Record<string, string[]>;
}

/** Most links a trail may have. */
export const LIMIT = 6;
/** The shortest trail must leave room to take detours, and need more than one guess. */
export const MIN_SHORTEST = 3;
export const MAX_SHORTEST = 4;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function text(v: unknown, max: number, what: string): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new Error(`${what} must be 1–${max} characters`);
  return v;
}

/** Fewest links from start to goal over shared actors, or null when unreachable. */
export function shortestLength(p: Puzzle): number | null {
  const seen = new Set([p.start]);
  let frontier = [p.start];
  for (let links = 1; frontier.length; links++) {
    const next: string[] = [];
    for (const movie of frontier) {
      for (const other of Object.keys(p.cast)) {
        if (seen.has(other) || !p.cast[movie]!.some((a) => p.cast[other]!.includes(a))) continue;
        if (other === p.goal) return links;
        seen.add(other);
        next.push(other);
      }
    }
    frontier = next;
  }
  return null;
}

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isRecord(raw) || !isRecord(raw.cast)) throw new Error("expected { start, goal, cast }");
  const cast: Record<string, string[]> = {};
  const movies = Object.entries(raw.cast);
  if (movies.length < 8 || movies.length > 16) throw new Error("cast must list 8–16 movies");
  for (const [movie, actors] of movies) {
    text(movie, 40, "movie title");
    if (!Array.isArray(actors) || actors.length < 1 || actors.length > 4) throw new Error(`${movie}: list 1–4 actors`);
    cast[movie] = actors.map((a) => text(a, 32, `${movie}: actor`));
  }
  const start = text(raw.start, 40, "start");
  const goal = text(raw.goal, 40, "goal");
  if (!(start in cast) || !(goal in cast) || start === goal) throw new Error("start and goal must be two different movies in the cast");
  const puzzle = { start, goal, cast };
  const shortest = shortestLength(puzzle);
  if (shortest === null || shortest < MIN_SHORTEST || shortest > MAX_SHORTEST) {
    throw new Error(`the shortest trail must be ${MIN_SHORTEST}–${MAX_SHORTEST} links (it is ${shortest ?? "unreachable"})`);
  }
  return puzzle;
}

export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: `${p.start} -> ${p.goal}`, options: Object.keys(p.cast) };
}
