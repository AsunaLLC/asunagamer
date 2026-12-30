/** Sell the Mews' daily payload checks, quality gate and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { seeded } from "@purrhaps/play/shuffle";
import { newsReader, play, typicalBot } from "./bots";
import { analyse, finalMoney, headlineMonths, isLegacy, puzzleProblem, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The story (company and window) is the answer; its headlines are the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: `${p.company} ${p.months[0]} to ${p.months.at(-1)}`,
    options: p.chapters.flat().map((h) => h.text),
  };
}

/** The clear line: random moves must not get within this share of the best run, or clearing means exact timing. */
export const MAX_CHANCE_PERCENT = 75;
/** The best run must beat holding by at least this multiple, or there's no story to time. */
export const MIN_BEST_OVER_HOLD = 1.4;
/** A headline's direction is judged on the next HORIZON months of closes. */
export const HORIZON = 2;
/** A move this small either way is flat: neither honest nor misleading. */
export const FLAT_MOVE = 0.03;
/** At most this many headlines may point the wrong way (good news before a fall, bad news before a rise). */
export const MAX_MISLEADING = 1;
/** A typical news reader (bots.ts) must clear at least this share of runs. */
export const MIN_TYPICAL_CLEARS = 0.8;
// Enough runs that the seed can't decide a story (about one point either way).
const TYPICAL_RUNS = 2000;
/** At least this share of headlines must be good or bad news, not neutral. */
export const MIN_TONED_SHARE = 2 / 3;

export type Pointing = "right" | "wrong" | "flat" | "neutral";

/** Whether a headline pointed the way the price went over the next HORIZON months. */
export function pointing(p: Puzzle, month: number, tone: Puzzle["chapters"][number][number]["tone"]): Pointing {
  if (tone === "neutral") return "neutral";
  const later = p.close[Math.min(p.close.length - 1, month + HORIZON)]! / p.close[month]! - 1;
  if (Math.abs(later) < FLAT_MOVE) return "flat";
  return (later > 0) === (tone === "good") ? "right" : "wrong";
}

/**
 * Stories that would play badly even though they're valid. A story ships only
 * if timing matters (holding is Knocked off and the best run is well above
 * it), clearing doesn't need exact timing (the chance line isn't too close to
 * the best run), the best run needs moves after chapter 1, the headlines are
 * mostly honest, and a player who simply follows them clears it.
 */
export function qualityProblems(p: Puzzle): string[] {
  if (isLegacy(p)) return legacyQualityProblems(p);
  const out: string[] = [];
  const a = analyse(p);
  if (a.holdPercent >= a.chancePercent) out.push(`holding scores ${a.holdPercent}%, at or above the chance line (${a.chancePercent}%)`);
  if (a.chancePercent > MAX_CHANCE_PERCENT) out.push(`random moves get ${a.chancePercent}% of the best run (at most ${MAX_CHANCE_PERCENT}%)`);
  if (a.best < a.hold * MIN_BEST_OVER_HOLD) out.push(`the best run is only ${(a.best / a.hold).toFixed(2)}x holding`);
  if (a.bestPlan.length < 2) out.push("the best run needs at least two moves");
  const span = p.months.length / 3;
  if (!a.bestPlan.some((m) => m >= span)) out.push("the best run never moves after chapter 1");
  const months = headlineMonths(p).flat();
  const flat = p.chapters.flat();
  const ways = months.map((m, i) => pointing(p, m, flat[i]!.tone));
  const wrong = ways.filter((w) => w === "wrong").length;
  if (wrong > MAX_MISLEADING) out.push(`${wrong} headlines point the wrong way (at most ${MAX_MISLEADING})`);
  const toned = ways.filter((w) => w !== "neutral").length;
  if (toned < MIN_TONED_SHARE * ways.length) out.push(`only ${toned} of ${ways.length} headlines are good or bad news`);
  const follower = play(p, newsReader(0, 0), () => 0.5);
  if (follower.outcome !== "won") out.push("a player who follows every headline doesn't clear it");
  else {
    const r = seeded(1);
    let clears = 0;
    for (let i = 0; i < TYPICAL_RUNS; i++) if (play(p, typicalBot, r).outcome === "won") clears++;
    if (clears / TYPICAL_RUNS < MIN_TYPICAL_CLEARS) {
      out.push(`a typical news reader clears ${Math.round((100 * clears) / TYPICAL_RUNS)}% of runs (at least ${MIN_TYPICAL_CLEARS * 100}%)`);
    }
  }
  if (finalMoney(p, []) <= 0) out.push("prices must stay positive");
  return out;
}

// ------------------------------------------------------------------ the original rules

const LEGACY_MAX_CHANCE_PERCENT = 50;
/** The best run must beat holding by at least this multiple, or there's no story to time. */
const LEGACY_MIN_BEST_OVER_HOLD = 1.5;
/** A headline whose tone the next three months contradict (good news, then a fall of this much). */
const DECOY_MOVE = 0.1;
const MIN_DECOYS = 2;

/**
 * The original gate, for stories under the original rules (no `rules`): they
 * were written and published against it, so it stays as it was.
 *
 * Stories that would play badly even though they're valid. A story ships only
 * if timing matters (holding is Knocked off and the best run is well above
 * it), random switching rarely gets lucky (the chance line is low), the best
 * run needs moves after chapter 1, and some headlines mislead.
 */
function legacyQualityProblems(p: Puzzle): string[] {
  const out: string[] = [];
  const a = analyse(p);
  if (a.holdPercent >= a.chancePercent) out.push(`holding scores ${a.holdPercent}%, at or above the chance line (${a.chancePercent}%)`);
  if (a.chancePercent > LEGACY_MAX_CHANCE_PERCENT) out.push(`random moves get ${a.chancePercent}% of the best run (at most ${LEGACY_MAX_CHANCE_PERCENT}%)`);
  if (a.best < a.hold * LEGACY_MIN_BEST_OVER_HOLD) out.push(`the best run is only ${(a.best / a.hold).toFixed(2)}x holding`);
  if (a.bestPlan.length < 2) out.push("the best run needs at least two moves");
  const span = p.months.length / 3;
  if (!a.bestPlan.some((m) => m >= span)) out.push("the best run never moves after chapter 1");
  const months = headlineMonths(p).flat();
  const tones = p.chapters.flat().map((h) => h.tone);
  const last = p.close.length - 1;
  const decoys = months.filter((m, i) => {
    const later = p.close[Math.min(last, m + 3)]! / p.close[m]! - 1;
    return (tones[i] === "good" && later <= -DECOY_MOVE) || (tones[i] === "bad" && later >= DECOY_MOVE);
  }).length;
  if (decoys < MIN_DECOYS) out.push(`only ${decoys} headline(s) mislead (good news before a fall or bad news before a rise); need ${MIN_DECOYS}`);
  if (finalMoney(p, []) <= 0) out.push("prices must stay positive");
  return out;
}
