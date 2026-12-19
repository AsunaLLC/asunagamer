/** Seeded stacks that pass the quality gate, for the simulations (and for Mewtex to draft from). DOM-free. */
import { qualityProblems } from "./content";
import type { Puzzle } from "./logic";

export type Rand = () => number;

/** Mulberry32: a small seeded generator. */
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(n: number, r: Rand): number[] {
  const s = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [s[i], s[j]] = [s[j]!, s[i]!];
  }
  return s;
}

/** `count` good stacks of `n` boxes. */
export function generate(count: number, n: number, seed = 1): Puzzle[] {
  const r = rng(seed);
  const out: Puzzle[] = [];
  while (out.length < count) {
    const p = { stack: shuffled(n, r) };
    if (p.stack.some((s, i) => s !== i + 1) && qualityProblems(p).length === 0) out.push(p);
  }
  return out;
}
