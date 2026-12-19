/**
 * Simulated players for Sell the Mews, shared by the difficulty test and the
 * story authoring tool. DOM-free.
 */
import { allPlans, CHAPTERS, finalMoney, headlineMonths, MAX_MOVES, playChapter, type Puzzle, resultOf, type State } from "./logic";

export type Rand = () => number;

export function gauss(r: Rand): number {
  return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}

/** A bot decides one chapter's picks (indices in that chapter) from the story so far. */
export type Bot = (p: Puzzle, state: State, r: Rand) => number[];

export function play(p: Puzzle, bot: Bot, r: Rand) {
  let state: State = { chapters: [] };
  while (state.chapters.length < CHAPTERS) state = playChapter(state, p, bot(p, state, r)) ?? playChapter(state, p, [])!;
  return resultOf(state, p)!;
}

const used = (s: State) => s.chapters.reduce((n, c) => n + c.length, 0);
const holdingNow = (s: State) => used(s) % 2 === 0;

/** Random: a random number of the moves left, on random headlines. */
export const randomBot: Bot = (p, s, r) => {
  const n = p.chapters[s.chapters.length]!.length;
  const k = Math.floor(r() * (Math.min(MAX_MOVES - used(s), n) + 1));
  const idx = Array.from({ length: n }, (_, i) => i);
  const out: number[] = [];
  while (out.length < k) out.push(idx.splice(Math.floor(r() * idx.length), 1)[0]!);
  return out.sort((a, b) => a - b);
};

/** Naive: takes headlines at face value. Sells on bad news, buys back on good news. */
export const naiveBot: Bot = (p, s) => {
  let holding = holdingNow(s);
  let left = MAX_MOVES - used(s);
  const out: number[] = [];
  p.chapters[s.chapters.length]!.forEach((h, i) => {
    if (left > 0 && ((holding && h.tone === "bad") || (!holding && h.tone === "good"))) {
      out.push(i);
      holding = !holding;
      left--;
    }
  });
  return out;
};

/** Skipper: ignores the headlines; follows the last chapter's price trend (sells after a fall, buys after a rise). */
export const skipperBot: Bot = (p, s) => {
  const c = s.chapters.length;
  if (c === 0 || used(s) >= MAX_MOVES) return [];
  const span = p.months.length / CHAPTERS;
  const change = p.close[c * span - 1]! / p.close[(c - 1) * span]! - 1;
  if ((holdingNow(s) && change < -0.1) || (!holdingNow(s) && change > 0.1)) return [0];
  return [];
};

/**
 * A planner that knows the story roughly: it sees the prices already played
 * and guesses later ones with noise (log sd `sigma`), picks the best plan for
 * its guess, and commits this chapter's part. sigma 0 is a perfect player.
 */
export const planner = (sigma: number): Bot => (p, s, r) => {
  const c = s.chapters.length;
  const span = p.months.length / CHAPTERS;
  const months = headlineMonths(p);
  const done = s.chapters.flatMap((picks, cc) => picks.map((i) => months[cc]![i]!));
  const guess: Puzzle = { ...p, close: p.close.map((x, m) => (m < c * span ? x : x * Math.exp(sigma * gauss(r)))) };
  const left = MAX_MOVES - done.length;
  const ahead = months.slice(c).flat();
  let best = -Infinity;
  let pick: number[] = [];
  for (const plan of allPlans(p)) {
    if (plan.length > left || plan.some((m) => !ahead.includes(m))) continue;
    const money = finalMoney(guess, [...done, ...plan]);
    if (money > best) {
      best = money;
      pick = plan;
    }
  }
  return pick.filter((m) => months[c]!.includes(m)).map((m) => months[c]!.indexOf(m));
};

/** A typical player: knows the story roughly (prices guessed within about 30%). */
export const TYPICAL_SIGMA = 0.3;

/** Share of runs a bot clears (scores above the chance line). */
export function winRate(p: Puzzle, bot: Bot, runs: number, r: Rand): number {
  let won = 0;
  for (let i = 0; i < runs; i++) if (play(p, bot, r).outcome === "won") won++;
  return won / runs;
}
