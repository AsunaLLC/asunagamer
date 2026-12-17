/**
 * Pure rules for Purrlap. No DOM here, so it is easy to test.
 *
 * Three overlapping yarn loops, each a fact ("Landlocked", "A monarchy", …),
 * and eight things to sort. The player drags each thing into the region of
 * the diagram where it belongs (inside any mix of loops, or outside all
 * three) and pounces. Feedback is one number per loop: how many things are on
 * the wrong side of that loop. Fix them all.
 *
 * Knowledge gets a player started; the per-loop counts finish it: moving one
 * thing across one loop between pounces is an experiment. See
 * difficulty.test.ts for why the counts are per loop and why there are four
 * pounces.
 */
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import type { CompleteResult } from "@purrhaps/sdk";

export const RINGS = 3;
export const ITEMS = 8;
/** Regions are bitmasks: bit r set means inside loop r. 0 is outside all three. */
export const REGIONS = 1 << RINGS;

export interface Item {
  label: string;
  /** Which loops it belongs in, one flag per ring. */
  in: [boolean, boolean, boolean];
}

export interface Puzzle {
  rings: [string, string, string];
  items: Item[];
  /** Where the facts come from, shown in the review. */
  source: string;
}

export interface State {
  /** Each pounce: a region for every item, in payload order. */
  pounces: number[][];
  /** Regions placed so far for the next pounce (-1 = still in the basket). Saved so a reload keeps it. */
  draft?: number[];
}

export type Status = "playing" | "won" | "lost";

export const truthOf = (item: Item) => item.in.reduce((m, b, r) => m | (b ? 1 << r : 0), 0);

export function puzzleProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "puzzle must be an object";
  const q = p as Puzzle;
  if (!Array.isArray(q.rings) || q.rings.length !== RINGS || !q.rings.every((r) => typeof r === "string" && r.trim() && r.length <= 28)) {
    return `rings must be ${RINGS} labels of 1–28 characters`;
  }
  if (!Array.isArray(q.items) || q.items.length !== ITEMS) return `items must be a list of ${ITEMS}`;
  for (const [i, it] of (q.items as unknown[]).entries()) {
    const item = it as Partial<Item> | null;
    if (!item || typeof item.label !== "string" || !item.label.trim() || item.label.length > 18) return `item ${i + 1}: label must be 1–18 characters`;
    if (!Array.isArray(item.in) || item.in.length !== RINGS || !item.in.every((b) => typeof b === "boolean")) return `item ${i + 1}: in must be ${RINGS} true/false flags`;
  }
  if (new Set(q.items.map((i) => i.label.toLowerCase())).size !== ITEMS) return "item labels must be different";
  if (typeof q.source !== "string" || !q.source.trim() || q.source.length > 200) return "source must be 1–200 characters";
  // Every loop needs members and non-members, and the answer must use at least four regions.
  for (let r = 0; r < RINGS; r++) {
    const inside = q.items.filter((i) => i.in[r]).length;
    if (inside === 0 || inside === ITEMS) return `loop ${r + 1} must hold some items and leave some out`;
  }
  if (new Set(q.items.map(truthOf)).size < 4) return "the items must spread over at least four regions";
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

/** Per loop: how many things are on the wrong side of it. */
export function errors(placement: readonly number[], p: Puzzle): number[] {
  return Array.from({ length: RINGS }, (_, r) => p.items.filter((item, i) => (((placement[i]! >> r) & 1) === 1) !== item.in[r]).length);
}

export const isRight = (placement: readonly number[], p: Puzzle) => errors(placement, p).every((e) => e === 0);

export function statusOf(state: State, p: Puzzle, maxTries: number): Status {
  if (state.pounces.some((x) => isRight(x, p))) return "won";
  return state.pounces.length >= maxTries ? "lost" : "playing";
}

export type PounceProblem = "over" | "unplaced" | "again" | null;

export function pounceProblem(state: State, p: Puzzle, maxTries: number, placement: readonly number[]): PounceProblem {
  if (statusOf(state, p, maxTries) !== "playing") return "over";
  if (placement.length !== ITEMS || !placement.every((x) => Number.isInteger(x) && x >= 0 && x < REGIONS)) return "unplaced";
  if (state.pounces.some((x) => x.every((v, i) => v === placement[i]))) return "again";
  return null;
}

export function pounce(state: State, p: Puzzle, maxTries: number, placement: readonly number[]): State {
  if (pounceProblem(state, p, maxTries, placement)) return state;
  return { pounces: [...state.pounces.map((x) => [...x]), [...placement]], draft: [...placement] };
}

/** Attempts model: right on the first pounce is purrfect. */
export function scoreFor(pounces: number): number {
  return [100, 85, 70, 55][pounces - 1] ?? 40;
}

const SHARE_DIGITS = ["0️⃣", "1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣"];

export function shareBody(state: State, p: Puzzle): string {
  const rows = state.pounces.map((x) => {
    const e = errors(x, p);
    return e.every((n) => n === 0) ? `${SHARE_EMOJI.hit.repeat(3)} ${PAW}` : e.map((n) => (n === 0 ? SHARE_EMOJI.hit : SHARE_DIGITS[n]!)).join("");
  });
  return [`${PAW} 3 loops, 8 things`, ...rows].join("\n");
}

export function resultOf(state: State, p: Puzzle, maxTries: number): CompleteResult | null {
  const outcome = statusOf(state, p, maxTries);
  if (outcome === "playing") return null;
  const share = shareBody(state, p);
  if (outcome === "lost") {
    const best = Math.min(...state.pounces.map((x) => errors(x, p).reduce((a, b) => a + b, 0)));
    return { outcome, tries: maxTries, shareBody: share, scoreLabel: `Out of pounces · ${best} off at best`, score: 0, perfect: false };
  }
  const index = state.pounces.findIndex((x) => isRight(x, p)) + 1;
  const score = scoreFor(index);
  const perfect = score === 100;
  return {
    outcome,
    tries: index,
    shareBody: share,
    scoreLabel: `Sorted in ${index} pounce${index === 1 ? "" : "s"}${perfect ? " · Purrfect!" : ""}`,
    score,
    perfect,
  };
}

export function restoreState(saved: unknown, p: Puzzle, maxTries: number): State {
  const s = saved as Partial<State> | null;
  let state: State = { pounces: [] };
  const raw = Array.isArray(s?.pounces) ? (s.pounces as unknown[]) : [];
  for (const x of raw) {
    if (!Array.isArray(x)) break;
    const next = pounce(state, p, maxTries, x as number[]);
    if (next === state) break;
    state = next;
  }
  const d = s?.draft;
  if (Array.isArray(d) && d.length === ITEMS && d.every((v) => Number.isInteger(v) && v >= -1 && v < REGIONS)) state = { ...state, draft: [...(d as number[])] };
  return state;
}

/** The how-to-play demo (not a real puzzle). */
export const DEMO: Puzzle = {
  rings: ["Has stripes", "Lives in water", "Black and white"],
  items: [
    { label: "Zebra", in: [true, false, true] },
    { label: "Tiger", in: [true, false, false] },
    { label: "Orca", in: [false, true, true] },
    { label: "Clownfish", in: [true, true, false] },
    { label: "Panda", in: [false, false, true] },
    { label: "Goldfish", in: [false, true, false] },
    { label: "Camel", in: [false, false, false] },
    { label: "Skunk", in: [true, false, true] },
  ],
  source: "Made up for the demo.",
};
