/** A seeded random number generator (mulberry32): the same seed, the same numbers. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Run a bot `runs` times with seeds 1..runs (a random bot for the ladder test, say). */
export function botRuns<R>(runs: number, play: (rand: () => number) => R): R[] {
  return Array.from({ length: runs }, (_, i) => play(seeded(i + 1)));
}

/** Deterministic shuffle (mulberry32 + Fisher–Yates) so the schedule is stable. */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const rand = seeded(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * A stable positive 31-bit seed from a puzzle payload (FNV-1a over its JSON),
 * so shuffles and Mewtex's lines depend on the content, not on the day.
 */
export function contentSeed(value: unknown): number {
  const text = JSON.stringify(value) ?? "";
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h & 0x7fffffff) || 1;
}
