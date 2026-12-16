/**
 * Forgiving name matching: case, accents, punctuation, "St." / "Saint",
 * "&" / "and", a leading "the", and small typos all resolve to the same entry.
 * Pure functions, shared by the game and the build script.
 */

/** Lowercase words with accents, punctuation, "the" and "and" removed. */
export function words(text: string): string[] {
  const plain = text
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const list = plain ? plain.split(" ") : [];
  const out = list
    .map((w) => (w === "st" || w === "ste" ? "saint" : w))
    .filter((w) => w !== "and" && w !== "the");
  return out;
}

/** The lookup key for a name: its words run together. */
export function keyOf(text: string): string {
  return words(text).join("");
}

/** Optimal string alignment distance (Damerau–Levenshtein with adjacent swaps). */
export function distance(a: string, b: string, max = Infinity): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    const row: number[] = [i];
    for (let j = 1; j <= b.length; j++) {
      if (i === 0) {
        row.push(j);
        continue;
      }
      const prev = rows[i - 1]!;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, rows[i - 2]![j - 2]! + 1);
      row.push(d);
    }
    rows.push(row);
  }
  return rows[a.length]![b.length]!;
}

/** Typos allowed for a key of this length: none for short names. */
export function typoAllowance(length: number): number {
  return length < 5 ? 0 : length < 9 ? 1 : 2;
}

export type Lookup<T> = Map<string, T>;

export type Match<T> =
  | { kind: "exact"; ref: T }
  | { kind: "fuzzy"; ref: T }
  | { kind: "ambiguous"; refs: T[] }
  | { kind: "none" };

/**
 * Find what `input` names. An exact key wins; otherwise the single closest key
 * within the typo allowance. Two different entries equally close is ambiguous.
 */
export function lookup<T>(table: Lookup<T>, input: string): Match<T> {
  const key = keyOf(input);
  if (!key) return { kind: "none" };
  const exact = table.get(key);
  if (exact !== undefined) return { kind: "exact", ref: exact };
  const allow = typoAllowance(key.length);
  if (allow === 0) return { kind: "none" };
  let best = allow + 1;
  let refs: T[] = [];
  for (const [k, ref] of table) {
    const d = distance(key, k, allow);
    if (d > allow) continue;
    if (d < best) {
      best = d;
      refs = [ref];
    } else if (d === best && !refs.includes(ref)) {
      refs.push(ref);
    }
  }
  if (refs.length === 1) return { kind: "fuzzy", ref: refs[0]! };
  if (refs.length > 1) return { kind: "ambiguous", refs };
  return { kind: "none" };
}
