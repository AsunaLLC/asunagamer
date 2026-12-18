import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import type { Puzzle } from "./content";

export type { Puzzle };
/** Picks per puzzle (package.json `maxTries`). Undo is free, but an undone pick still counts. */
export const limit = 5;

export type Status = "playing" | "won" | "lost";

/** A move: pick a movie to add a link, or `null` to undo the last link. */
export type Move = string | null;

/** Where a game stands after its moves. */
export interface Play {
  moves: Move[];
  /** The movies after the start, in order. */
  trail: string[];
  /** Picks made so far, including picks that were later undone. */
  picks: number;
}

/** One link of a trail: the movie reached and the actor it shares with the movie before. */
export interface Step {
  actor: string;
  movie: string;
}

export function link(p: Puzzle, a: string, b: string) {
  return p.cast[a]!.find((actor) => p.cast[b]!.includes(actor));
}

const end = (p: Puzzle, trail: string[]) => trail.at(-1) ?? p.start;

/** Movies that can extend the trail: unused, and sharing an actor with its last movie. */
export function options(p: Puzzle, trail: string[]) {
  const last = end(p, trail);
  if (last === p.goal) return [];
  return Object.keys(p.cast).filter((name) => name !== p.start && !trail.includes(name) && link(p, last, name));
}

export function status(p: Puzzle, play: Play): Status {
  if (end(p, play.trail) === p.goal) return "won";
  return play.picks >= limit ? "lost" : "playing";
}

export function canUndo(p: Puzzle, play: Play) {
  return play.trail.length > 0 && status(p, play) === "playing";
}

export const fresh = (): Play => ({ moves: [], trail: [], picks: 0 });

/** Apply one move, or throw if it is not legal right now. */
export function apply(p: Puzzle, play: Play, move: Move): Play {
  if (status(p, play) !== "playing") throw new Error("The game is over.");
  if (move === null) {
    if (!canUndo(p, play)) throw new Error("Nothing to undo.");
    return { moves: [...play.moves, null], trail: play.trail.slice(0, -1), picks: play.picks };
  }
  if (!options(p, play.trail).includes(move)) throw new Error("Invalid movie link.");
  return { moves: [...play.moves, move], trail: [...play.trail, move], picks: play.picks + 1 };
}

/**
 * Rebuild a game from saved moves (a plain list of picks from older versions also works).
 * Replaying stops where the game ends: a board saved under a looser pick limit
 * (7 before 0.7.0) ends at today's limit instead of failing to open.
 */
export function restore(p: Puzzle, value: unknown): Play {
  let play = fresh();
  if (value === null) return play;
  if (!Array.isArray(value) || value.length > 64) throw new Error("Invalid saved trail.");
  for (const move of value) {
    if (status(p, play) !== "playing") break;
    if (move !== null && typeof move !== "string") throw new Error("Invalid saved move.");
    play = apply(p, play, move);
  }
  return play;
}

/** Movies picked and then undone, in the order they were picked. */
export function undone(play: Play): string[] {
  const out: string[] = [];
  const trail: string[] = [];
  for (const move of play.moves) {
    if (move === null) out.push(trail.pop()!);
    else trail.push(move);
  }
  return out;
}

/**
 * Fewest links from the end of the trail to the goal without reusing the start
 * or any movie already on the trail: 0 at the goal, null at a dead end.
 */
export function distance(p: Puzzle, trail: string[]): number | null {
  const from = end(p, trail);
  if (from === p.goal) return 0;
  const seen = new Set([p.start, ...trail]);
  let frontier = [from];
  for (let links = 1; frontier.length; links++) {
    const next: string[] = [];
    for (const movie of frontier) {
      for (const other of Object.keys(p.cast)) {
        if (seen.has(other) || !link(p, movie, other)) continue;
        if (other === p.goal) return links;
        seen.add(other);
        next.push(other);
      }
    }
    frontier = next;
  }
  return null;
}

/** The trail as shared-actor links, for display. */
export function steps(p: Puzzle, trail: string[]): Step[] {
  let last = p.start;
  return trail.map((movie) => {
    const step = { actor: link(p, last, movie)!, movie };
    last = movie;
    return step;
  });
}

const shortestMemo = new WeakMap<Puzzle, string[]>();

/** The shortest legal trail from start to goal (breadth-first, cast order breaks ties). Puzzles never change, so it is memoized. */
export function shortest(p: Puzzle): string[] {
  const known = shortestMemo.get(p);
  if (known) return [...known];
  const queue: string[][] = [[]];
  for (let trail = queue.shift(); trail; trail = queue.shift()) {
    if (end(p, trail) === p.goal) {
      shortestMemo.set(p, trail);
      return [...trail];
    }
    for (const movie of options(p, trail)) queue.push([...trail, movie]);
  }
  throw new Error("No trail reaches the goal.");
}

export interface Score {
  picks: number;
  /** Picks beyond the shortest trail: undone picks and longer routes both count. */
  extra: number;
  /** 0..100. See `scoreOf`. */
  score: number;
  perfect: boolean;
  scoreLabel: string;
}

/** Points lost per pick beyond the shortest trail (an undone pick counts too). */
export const EXTRA_COST = 15;

/**
 * Score a finished game against the shortest trail ("par", always 4 links).
 * Matching it scores 100 (Purrfect); each extra pick costs 15 points, so with
 * seven picks: 4 → 100, 5 → 85, 6 → 70, 7 → 55. Running out of picks scores 0.
 */
export function scoreOf(p: Puzzle, play: Play): Score {
  const { picks } = play;
  if (status(p, play) !== "won") return { picks, extra: 0, score: 0, perfect: false, scoreLabel: OUT_OF_TRIES };
  const par = shortest(p).length;
  const extra = Math.max(0, picks - par);
  return {
    picks,
    extra,
    score: Math.max(1, 100 - EXTRA_COST * extra),
    perfect: extra === 0,
    scoreLabel: parLabel(picks, ["pick", "picks"], par),
  };
}

/** Spoiler-free share text: a paw per pick, a reel if it stayed on the trail, a puff if it was undone. */
export function shareBody(p: Puzzle, play: Play): string {
  const won = status(p, play) === "won";
  const marks: string[] = [];
  const onTrail: number[] = [];
  for (const move of play.moves) {
    if (move === null) {
      marks[onTrail.pop()!] = "💨";
      continue;
    }
    onTrail.push(marks.length);
    marks.push(move === p.goal ? "🏁" : "🎞️");
  }
  const { extra, perfect } = scoreOf(p, play);
  const line = `🎬${marks.map((mark) => `🐾${mark}`).join("")}${won ? "" : "🙀"}`;
  const note = !won
    ? "Ran out of picks before the credits."
    : perfect
      ? "Purrfect: not a single wasted pick."
      : `Sniffed out the finish with ${extra} extra ${extra === 1 ? "pick" : "picks"}.`;
  return `${line}\n${note}`;
}
