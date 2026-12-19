/**
 * Bots for the difficulty simulation (difficulty.test.ts). They play the real
 * rules from logic.ts. DOM-free; not part of the game bundle.
 */
import { type Rand, shuffled } from "./generate";
import { blanksOf, juggle, landing, type Puzzle, resultOf, type RunResult, solutionOf, type State } from "./logic";

/** What a bot sees after each run: the pattern it juggled and what happened. */
export interface Seen {
  pattern: number[];
  result: RunResult;
}

export type Bot = (p: Puzzle, r: Rand) => (seen: readonly Seen[]) => number[];

export interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

export function play(p: Puzzle, bot: Bot, r: Rand, maxTries: number): Run {
  const next = bot(p, r);
  const seen: Seen[] = [];
  const state: State = { slots: p.fixed.map(() => null), runs: [] };
  while (state.runs.length < maxTries) {
    const pattern = next(seen);
    state.runs.push(pattern);
    const result = juggle(pattern);
    seen.push({ pattern, result });
    if (result.ok) break;
  }
  const res = resultOf(state, p, maxTries)!;
  return { won: res.outcome === "won", tries: res.tries, score: res.score ?? 0, perfect: !!res.perfect };
}

const key = (xs: readonly number[]) => xs.join(",");

/** Every distinct way to deal hand heights onto the blanks (ignores whether it works). */
export function deals(p: Puzzle): number[][] {
  const blanks = blanksOf(p);
  const counts = new Map<number, number>();
  for (const h of p.hand) counts.set(h, (counts.get(h) ?? 0) + 1);
  const pattern = p.fixed.map((h) => h ?? 0);
  const out: number[][] = [];
  const walk = (k: number) => {
    if (k === blanks.length) return void out.push([...pattern]);
    for (const [h, c] of counts) {
      if (!c) continue;
      counts.set(h, c - 1);
      pattern[blanks[k]!] = h;
      walk(k + 1);
      counts.set(h, c);
    }
  };
  walk(0);
  return out;
}

/** A random deal of the hand (as a person dealing blind would). */
function randomDeal(p: Puzzle, r: Rand): number[] {
  const hand = shuffled(p.hand, r);
  let k = 0;
  return p.fixed.map((h) => h ?? hand[k++]!);
}

/** Random: deals the hand at random, never repeating a run. */
export const randomBot: Bot = (p, r) => (seen) => {
  const tried = new Set(seen.map((s) => key(s.pattern)));
  for (let i = 0; i < 200; i++) {
    const d = randomDeal(p, r);
    if (!tried.has(key(d))) return d;
  }
  return randomDeal(p, r);
};

/**
 * Naive: fills the blanks left to right, each with a card whose ball lands on a
 * beat nothing else has claimed so far (counting correctly), but never plans
 * ahead or backtracks. At a dead end it plays any card left.
 */
export const naiveBot: Bot = (p, r) => (seen) => {
  const tried = new Set(seen.map((s) => key(s.pattern)));
  let last: number[] = [];
  for (let attempt = 0; attempt < 50; attempt++) {
    const n = p.beats;
    const claimed = new Set<number>();
    p.fixed.forEach((h, i) => h !== null && claimed.add(landing(i, h, n)));
    const hand = shuffled(p.hand, r);
    const pattern = p.fixed.map((h) => h ?? 0);
    for (const b of blanksOf(p)) {
      const fits = hand.findIndex((h) => !claimed.has(landing(b, h, n)));
      const pick = fits >= 0 ? fits : 0;
      const h = hand.splice(pick, 1)[0]!;
      pattern[b] = h;
      claimed.add(landing(b, h, n));
    }
    last = pattern;
    if (!tried.has(key(pattern))) return pattern;
  }
  return last;
};

/**
 * Mechanic-skipper: never counts beats. It deals at random, then reads only
 * the crash mark: it swaps the card on the crashing beat (or the beat it
 * crashed into) with another card, hoping the crash goes away.
 */
export const skipperBot: Bot = (p, r) => (seen) => {
  const last = seen.at(-1);
  if (!last || last.result.ok) return randomBot(p, r)(seen);
  const tried = new Set(seen.map((s) => key(s.pattern)));
  const blanks = blanksOf(p);
  const { throwBeat, firstBeat } = last.result.crashes[0]!;
  const target = p.fixed[throwBeat] === null ? throwBeat : p.fixed[firstBeat] === null ? firstBeat : blanks[Math.floor(r() * blanks.length)]!;
  // The cards it could swap in: another blank's card, or one still in the hand.
  const inHand = [...p.hand];
  for (const b of blanks) inHand.splice(inHand.indexOf(last.pattern[b]!), 1);
  for (let i = 0; i < 60; i++) {
    const next = [...last.pattern];
    const others = blanks.filter((b) => b !== target);
    if (inHand.length && r() < inHand.length / (inHand.length + others.length)) {
      next[target] = inHand[Math.floor(r() * inHand.length)]!;
    } else {
      const o = others[Math.floor(r() * others.length)]!;
      [next[target], next[o]] = [next[o]!, next[target]!];
    }
    if (!tried.has(key(next))) return next;
  }
  return randomBot(p, r)(seen);
};

/**
 * Typical: a decent player who counts every throw and plans the whole deal,
 * but miscounts sometimes: a count that stays inside the loop slips with
 * probability `simple`, one that wraps past the end of the loop with `wrap`
 * (counting "round the corner" is where people slip). Each run recounts.
 * What a run showed (the arcs up to the crash) it then knows for sure, and it
 * never repeats a run.
 */
export function typicalBot(simple: number, wrap: number): Bot {
  return (p, r) => {
    const n = p.beats;
    const all = deals(p);
    const known = new Map<string, number>();
    return (seen) => {
      for (const s of seen) s.result.landings.forEach((at, i) => known.set(`${i}:${s.pattern[i]}`, at));
      const tried = new Set(seen.map((s) => key(s.pattern)));
      const perceived = new Map<string, number>();
      const count = (i: number, h: number) => {
        const k = `${i}:${h}`;
        const sure = known.get(k);
        if (sure !== undefined) return sure;
        let v = perceived.get(k);
        if (v === undefined) {
          const truth = landing(i, h, n);
          const slip = r() < (i + h >= n ? wrap : simple);
          v = slip ? (truth + (r() < 0.5 ? 1 : n - 1)) % n : truth;
          perceived.set(k, v);
        }
        return v;
      };
      let best: number[][] = [];
      let bestClash = Infinity;
      for (const d of all) {
        if (tried.has(key(d))) continue;
        const seenAt = new Set<number>();
        let clash = 0;
        for (let i = 0; i < n; i++) {
          const at = count(i, d[i]!);
          if (seenAt.has(at)) clash++;
          seenAt.add(at);
        }
        if (clash < bestClash) {
          bestClash = clash;
          best = [d];
        } else if (clash === bestClash) best.push(d);
      }
      return best.length ? best[Math.floor(r() * best.length)]! : all[0]!;
    };
  };
}

/** Strong: solves it exactly before the first run. */
export const strongBot: Bot = (p) => () => solutionOf(p);
