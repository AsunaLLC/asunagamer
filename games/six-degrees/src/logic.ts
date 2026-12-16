// Featured credits only, not exhaustive cast lists.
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
