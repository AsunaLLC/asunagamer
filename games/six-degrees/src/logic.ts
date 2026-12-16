// Featured credits only, not exhaustive cast lists. Every pairing below is a real credit.
const cast: Record<string, string[]> = {
  "Toy Story": ["Tom Hanks", "Tim Allen"],
  "Catch Me If You Can": ["Tom Hanks", "Leonardo DiCaprio"],
  "The Wolf of Wall Street": ["Leonardo DiCaprio", "Margot Robbie"],
  "Cast Away": ["Tom Hanks", "Helen Hunt"],
  "What Women Want": ["Helen Hunt", "Marisa Tomei"],
  "Crazy, Stupid, Love": ["Marisa Tomei", "Ryan Gosling", "Emma Stone"],
  "Galaxy Quest": ["Tim Allen", "Sigourney Weaver"],
  "Avatar": ["Sigourney Weaver", "Zoe Saldaña"],
  "Titanic": ["Kate Winslet", "Leonardo DiCaprio"],
  "Avatar: The Way of Water": ["Kate Winslet", "Zoe Saldaña", "Sigourney Weaver"],
  "La La Land": ["Emma Stone", "Ryan Gosling"],
  "Barbie": ["Margot Robbie", "Ryan Gosling"],
};

export const first = "Toy Story";
export const goal = "Barbie";
export const limit = 6;

export type Status = "playing" | "won" | "lost";

/** One link of a trail: the movie reached and the actor it shares with the movie before. */
export interface Step {
  actor: string;
  movie: string;
}

export function link(a: string, b: string) {
  return cast[a]!.find((actor) => cast[b]!.includes(actor));
}

export function options(path: string[]) {
  const last = path.at(-1) ?? first;
  if (last === goal || path.length >= limit) return [];
  return Object.keys(cast).filter((name) =>
    name !== first && !path.includes(name) && link(last, name));
}

export function restore(value: unknown) {
  const path: string[] = [];
  if (value === null) return path;
  if (!Array.isArray(value) || value.length > limit) throw new Error("Invalid saved chain.");
  for (const name of value) {
    if (!options(path).includes(name)) throw new Error("Invalid movie link.");
    path.push(name);
  }
  return path;
}

export function status(path: string[]): Status {
  if (path.at(-1) === goal) return "won";
  return options(path).length === 0 ? "lost" : "playing";
}

/** The trail as shared-actor links, for display. */
export function trail(path: string[]): Step[] {
  let last = first;
  return path.map((movie) => {
    const step = { actor: link(last, movie)!, movie };
    last = movie;
    return step;
  });
}

/** The shortest legal chain from `first` to `goal` (breadth-first, cast order breaks ties). */
export function shortest(): string[] {
  const queue: string[][] = [[]];
  for (let path = queue.shift(); path; path = queue.shift()) {
    if (path.at(-1) === goal) return path;
    for (const movie of options(path)) queue.push([...path, movie]);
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
export function scoreOf(path: string[]): Score {
  const links = path.length;
  if (status(path) !== "won") {
    return { links, detours: 0, score: 0, perfect: false, scoreLabel: "Lost the scent" };
  }
  const detours = Math.max(0, links - shortest().length);
  const perfect = detours === 0;
  const linkText = `${links} ${links === 1 ? "link" : "links"}`;
  return {
    links,
    detours,
    score: Math.max(1, 100 - DETOUR_COST * detours),
    perfect,
    scoreLabel: perfect
      ? `${linkText} · shortest trail!`
      : `${linkText} · ${detours} ${detours === 1 ? "detour" : "detours"}`,
  };
}

/** Spoiler-free share text: a reel per movie and a paw print per link, never their names. */
export function shareBody(path: string[]): string {
  const won = status(path) === "won";
  const reels = path.map((movie) => (movie === goal ? "🏁" : "🎞️"));
  const line = `🎬${reels.map((reel) => `🐾${reel}`).join("")}${won ? "" : "🙀"}`;
  const { detours, perfect } = scoreOf(path);
  const note = !won
    ? "Lost the scent before the credits."
    : perfect
      ? "Purrfect: not a single detour."
      : `Sniffed out the finish with ${detours} ${detours === 1 ? "detour" : "detours"}.`;
  return `${line}\n${note}`;
}
