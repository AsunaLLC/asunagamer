/**
 * Forgiving name matching for pounces, plus autocomplete. No DOM here.
 *
 * A guess resolves to one name from the bundled candidate list (or one of the
 * answer's accepted names): exact match first, then whole words ("Bowie"),
 * then small typos. Anything ambiguous or unknown is reported back instead of
 * costing a life.
 */

const FOLD: Record<string, string> = { ł: "l", ø: "o", æ: "ae", œ: "oe", ß: "ss", đ: "d", ð: "d", þ: "th", ı: "i" };

/** Lowercase, strip accents and punctuation, collapse spaces. */
export function normalize(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[łøæœßđðþı]/g, (c) => FOLD[c] ?? c)
    .replace(/&/g, " and ")
    .replace(/['’.]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

interface Entry {
  /** Display name. */
  name: string;
  /** Normalized full names that resolve to this entry. */
  keys: string[];
  /** Words of the display name, for autocomplete. */
  words: string[];
}

export interface NameIndex {
  entries: Entry[];
  answer: Entry;
}

export type Resolution =
  | { kind: "name"; name: string }
  | { kind: "ambiguous"; options: string[] }
  | { kind: "unknown" };

/** Candidates in popularity order; `accept` are extra names for the answer only. */
export function buildIndex(names: readonly string[], answer: string, accept: readonly string[]): NameIndex {
  const byKey = new Map<string, Entry>();
  const entries: Entry[] = [];
  const add = (name: string) => {
    const key = normalize(name);
    if (!key || byKey.has(key)) return byKey.get(key);
    const entry = { name, keys: [key], words: key.split(" ") };
    byKey.set(key, entry);
    entries.push(entry);
    return entry;
  };
  for (const n of names) add(n);
  const entry = add(answer)!;
  for (const a of accept) {
    const key = normalize(a);
    if (key && !entry.keys.includes(key)) entry.keys.push(key);
  }
  return { entries, answer: entry };
}

/** Names whose words start with every typed word, best first. Matches display names only. */
export function suggest(index: NameIndex, query: string, limit = 5): string[] {
  const q = normalize(query);
  if (q.length < 2) return [];
  const parts = q.split(" ");
  const starts: string[] = [];
  const others: string[] = [];
  for (const e of index.entries) {
    const key = e.keys[0]!;
    if (key.startsWith(q)) starts.push(e.name);
    else if (parts.every((p) => e.words.some((w) => w.startsWith(p)))) others.push(e.name);
    if (starts.length >= limit) break;
  }
  return [...starts, ...others].slice(0, limit);
}

/** Optimal string alignment distance, giving up once it exceeds `max`. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2]! + 1);
      cur.push(d);
      best = Math.min(best, d);
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length]!;
}

/** Typos allowed for a string of this length. */
function tolerance(length: number): number {
  return length <= 3 ? 0 : length <= 5 ? 1 : length <= 10 ? 2 : 3;
}

const MAX_OPTIONS = 5;

function pick(found: Entry[]): Resolution {
  if (found.length === 0) return { kind: "unknown" };
  if (found.length === 1) return { kind: "name", name: found[0]!.name };
  return { kind: "ambiguous", options: found.slice(0, MAX_OPTIONS).map((e) => e.name) };
}

export function resolve(index: NameIndex, guess: string): Resolution {
  const q = normalize(guess);
  if (!q) return { kind: "unknown" };

  const exact = index.entries.filter((e) => e.keys.includes(q));
  if (exact.length > 0) return pick(exact);

  // Whole words of a name, in any order: "mercury", "bowie david".
  const parts = q.split(" ");
  const words = index.entries.filter((e) => e.keys.some((k) => parts.every((p) => k.split(" ").includes(p))));
  if (words.length > 0) return pick(words);

  // Small typos, in the full name or (for one word) in any word of a name.
  const max = tolerance(q.length);
  if (max === 0) return { kind: "unknown" };
  let best = max + 1;
  let found: Entry[] = [];
  for (const e of index.entries) {
    let d = max + 1;
    for (const k of e.keys) {
      d = Math.min(d, distance(q, k, max));
      if (parts.length === 1) for (const w of k.split(" ")) if (w.length >= 4) d = Math.min(d, distance(q, w, max));
    }
    if (d < best) {
      best = d;
      found = [e];
    } else if (d === best && d <= max) found.push(e);
  }
  return pick(found);
}

export function isAnswer(index: NameIndex, name: string): boolean {
  return index.answer.keys.includes(normalize(name));
}
