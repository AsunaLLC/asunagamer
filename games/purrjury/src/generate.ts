/** A case generator for tests and for writing days: random statements, kept only if the case is fair. */
import { type Claim, holds, isValidPuzzle, parOf, type Puzzle } from "./logic";

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Rand = () => number;

const NAMES = ["Mochi", "Biscuit", "Pepper", "Juniper", "Waffles"];
const CLUES = ["paw prints on the counter", "fur on the curtain", "water on the floor", "crumbs under the table", "scratches on the chair"];

export function generate(count: number, seed = 1, minPar = 1): Puzzle[] {
  const r = rng(seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
  const out: Puzzle[] = [];
  while (out.length < count) {
    const n = 5;
    const cats = NAMES.slice(0, n);
    const clues = CLUES.slice(0, 4).map((text) => ({ text, there: r() < 0.5 }));
    const culprit = Math.floor(r() * n);
    const liarList = cats.map((_, i) => i).filter(() => r() < 0.4);
    if (!liarList.length || liarList.length > 3) continue;
    const liars = liarList.reduce((m, i) => m | (1 << i), 0);
    const there = (c: number) => clues[c]!.there;
    const statements: Claim[] = [];
    for (let speaker = 0; speaker < n; speaker++) {
      const lying = liarList.includes(speaker);
      for (let k = 0; k < 2; k++) {
        for (;;) {
          const kind = pick(["culprit", "culprit", "honest", "clue", "clue", "liars"] as const);
          const other = (Math.floor(r() * (n - 1)) + speaker + 1) % n;
          const claim: Claim =
            kind === "culprit"
              ? { kind, cat: Math.floor(r() * n), is: r() < 0.5 }
              : kind === "honest"
                ? { kind, cat: other, is: r() < 0.5 }
                : kind === "clue"
                  ? { kind, clue: Math.floor(r() * clues.length), is: r() < 0.5 }
                  : { kind, count: 1 + Math.floor(r() * 3) };
          const same = k === 1 && JSON.stringify(statements.at(-1)) === JSON.stringify(claim);
          if (!same && holds(claim, culprit, liars, there) !== lying) {
            statements.push(claim);
            break;
          }
        }
      }
    }
    const p: Puzzle = { scene: "Someone knocked the mug off the counter.", cats, clues, statements, culprit, liars: liarList };
    if (isValidPuzzle(p) && parOf(p) >= minPar) out.push(p);
  }
  return out;
}
