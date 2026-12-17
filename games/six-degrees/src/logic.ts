import { OUT_OF_PAWS, parLabel } from "@purrhaps/play/labels";
import { LIMIT, type Puzzle } from "./content";

export type { Puzzle };
export const limit = LIMIT;

export type Status = "playing" | "won" | "lost";

/** One link of a trail: the movie reached and the actor it shares with the movie before. */
export interface Step {
  actor: string;
  movie: string;
}

export function link(p: Puzzle, a: string, b: string) {
  return p.cast[a]!.find((actor) => p.cast[b]!.includes(actor));
}

export function options(p: Puzzle, path: string[]) {
  const last = path.at(-1) ?? p.start;
  if (last === p.goal || path.length >= limit) return [];
  return Object.keys(p.cast).filter((name) =>
    name !== p.start && !path.includes(name) && link(p, last, name));
}

export function restore(p: Puzzle, value: unknown) {
  const path: string[] = [];
  if (value === null) return path;
  if (!Array.isArray(value) || value.length > limit) throw new Error("Invalid saved chain.");
  for (const name of value) {
    if (!options(p, path).includes(name)) throw new Error("Invalid movie link.");
    path.push(name);
  }
  return path;
}

export function status(p: Puzzle, path: string[]): Status {
  if (path.at(-1) === p.goal) return "won";
  return options(p, path).length === 0 ? "lost" : "playing";
}

/** The trail as shared-actor links, for display. */
export function trail(p: Puzzle, path: string[]): Step[] {
  let last = p.start;
  return path.map((movie) => {
    const step = { actor: link(p, last, movie)!, movie };
    last = movie;
    return step;
  });
}

/** The shortest legal chain from start to goal (breadth-first, cast order breaks ties). */
export function shortest(p: Puzzle): string[] {
  const queue: string[][] = [[]];
  for (let path = queue.shift(); path; path = queue.shift()) {
    if (path.at(-1) === p.goal) return path;
    for (const movie of options(p, path)) queue.push([...path, movie]);
  }
  throw new Error("No chain reaches the goal.");
}

export interface Score {
  links: number;
  /** Links beyond the shortest chain. */
  detours: number;
  /** 0..100. See `scoreOf`. */
  score: number;
  perfect: boolean;
  scoreLabel: string;
}

/** Points lost per link beyond the shortest chain. */
export const DETOUR_COST = 15;

/**
 * Score a finished trail against the shortest possible one.
 * Matching it is Purrfect (100); each extra link costs 15 points, so with a
 * three-link optimum and a six-link limit: 3 → 100, 4 → 85, 5 → 70, 6 → 55.
 * Losing the scent (no route to the goal) scores 0.
 */
export function scoreOf(p: Puzzle, path: string[]): Score {
  const links = path.length;
  if (status(p, path) !== "won") {
    return { links, detours: 0, score: 0, perfect: false, scoreLabel: OUT_OF_PAWS };
  }
  const detours = Math.max(0, links - shortest(p).length);
  const perfect = detours === 0;
  return {
    links,
    detours,
    score: Math.max(1, 100 - DETOUR_COST * detours),
    perfect,
    // Par is the shortest trail, so links over par are the detours the score charges for.
    scoreLabel: parLabel(links, ["link", "links"], shortest(p).length),
  };
}

/** Spoiler-free share text: a reel per movie and a paw print per link, never their names. */
export function shareBody(p: Puzzle, path: string[]): string {
  const won = status(p, path) === "won";
  const reels = path.map((movie) => (movie === p.goal ? "🏁" : "🎞️"));
  const line = `🎬${reels.map((reel) => `🐾${reel}`).join("")}${won ? "" : "🙀"}`;
  const { detours, perfect } = scoreOf(p, path);
  const note = !won
    ? "Lost the scent before the credits."
    : perfect
      ? "Purrfect: not a single detour."
      : `Sniffed out the finish with ${detours} ${detours === 1 ? "detour" : "detours"}.`;
  return `${line}\n${note}`;
}
