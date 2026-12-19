/**
 * Difficulty simulation for Purrcession (references/depth-and-difficulty.md).
 *
 * Purrcession is a knowledge game: the bots differ in how well they know when
 * each event happened (a normal spread of sigma months around the truth) and in
 * whether they use the first check's marks. A bot that uses the marks re-draws
 * a pin from its own memory, keeping only months that agree with the mark
 * (off: more than 2 years from the old pin; close: within 2 years but not
 * within 6 months). The chart's 5-year lines let a player turn a known date
 * into a spot once one pin is anchored, so placement adds only a small error.
 *
 * Runs on the three levels, the queued dailies and 60 generated boards.
 */
import { describe, expect, it } from "vitest";
import { seeded } from "@purrhaps/play/testing";
import { ladderTier } from "@purrhaps/play/grade";
import playtest from "../../../content/levels/purrcession.json";
import { EVENTS, MIN_GAP, parsePuzzle, type Puzzle, truths } from "./content";
import { CHECKS, CLOSE_MONTHS, check, marks, movePin, newState, RIGHT_MONTHS, resultOf, type State } from "./logic";

type Rand = () => number;
const gauss = (r: Rand) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

/**
 * How well known each written event is: 0 famous (most people know the month), 1 known (the year,
 * roughly), 2 hazy (the decade). Generated boards draw a familiarity at random (30/40/30%).
 */
const FAME: Record<string, 0 | 1 | 2> = {
  "September 11 attacks": 0, "COVID-19 pandemic": 0, "Bankruptcy of Lehman Brothers": 1, "Gulf War": 1,
  "Russian invasion of Ukraine": 0, "Iraqi invasion of Kuwait": 1, "Hurricane Katrina": 1, "Iranian revolution": 2,
  "Black Monday (1987)": 1, "Nixon shock": 2, "Paul Volcker": 2, "Dot-com bubble": 1,
  "Apollo 11": 0, "Fall of the Berlin Wall": 0, "1973 oil crisis": 1, "Three Mile Island accident": 2,
};

interface Bot {
  /** Memory spread for an event of this familiarity, in months; null = no idea (uniform over the chart). */
  sigma(fame: 0 | 1 | 2): number | null;
  /** Placement error, in months. */
  aim: number;
  /** Uses the first check's marks. */
  reads: boolean;
}

const by = (famous: number, known: number, hazy: number) => (fame: 0 | 1 | 2) => [famous, known, hazy][fame]!;
const fameOf = (wiki: string, r: Rand): 0 | 1 | 2 => FAME[wiki] ?? (r() < 0.3 ? 0 : r() < 4 / 7 ? 1 : 2);

const BOTS: Record<string, Bot> = {
  random: { sigma: () => null, aim: 0, reads: false },
  /** Knows nothing but reads the marks: the mechanic without the knowledge. */
  blindReader: { sigma: () => null, aim: 0, reads: true },
  /** Knows roughly which era each event is from, and ignores the marks. */
  naive: { sigma: () => 36, aim: 3, reads: false },
  /** A typical player's memory, but never moves a pin after the first check. */
  skipper: { sigma: by(3, 10, 30), aim: 1.5, reads: false },
  /** A decent player: sure of some dates, roughly right on most, hazy on a few. */
  typical: { sigma: by(3, 10, 30), aim: 1.5, reads: true },
  /** Knows most dates to the month. */
  strong: { sigma: by(1, 2.5, 6), aim: 0.5, reads: true },
};

function draw(r: Rand, truth: number, sigma: number | null, aim: number, months: number, ok: (m: number) => boolean) {
  for (let i = 0; i < 400; i++) {
    const m = sigma === null ? r() * months : truth + sigma * gauss(r) + aim * gauss(r);
    const pin = Math.max(0, Math.min(months - 1, Math.round(m)));
    if (ok(pin)) return pin;
  }
  return null;
}

export function play(puzzle: Puzzle, bot: Bot, r: Rand) {
  const t = truths(puzzle);
  const months = puzzle.values.length;
  const sig = puzzle.events.map((e) => bot.sigma(fameOf(e.wiki, r)));
  let state: State = newState();
  for (let i = 0; i < EVENTS; i++) state = movePin(state, i, draw(r, t[i]!, sig[i]!, bot.aim, months, () => true), puzzle);
  for (let c = 0; c < CHECKS; c++) {
    if (c > 0) {
      const prev = state.checks.at(-1)!;
      const mk = marks(prev, puzzle);
      for (let i = 0; i < EVENTS; i++) {
        const was = prev[i]!;
        let next: number | null = was;
        if (!bot.reads) next = sig[i] === null ? draw(r, t[i]!, null, 0, months, () => true) : was;
        else if (mk[i] === "off") next = draw(r, t[i]!, sig[i]!, bot.aim, months, (m) => Math.abs(m - was) > CLOSE_MONTHS) ?? was;
        else if (mk[i] === "close") {
          next = draw(r, t[i]!, sig[i]!, bot.aim, months, (m) => Math.abs(m - was) <= CLOSE_MONTHS && Math.abs(m - was) > RIGHT_MONTHS) ?? was;
        }
        state = movePin(state, i, next, puzzle);
      }
    }
    state = check(state)!;
  }
  return resultOf(state, puzzle, [0, 1, 2, 3])!;
}

/** A random board on one of the levels' series: a 25 to 50 year window and four months at least 2 years apart. */
function generated(r: Rand, sources: Puzzle[]): Puzzle {
  const base = sources[Math.floor(r() * sources.length)]!;
  for (;;) {
    const months = 300 + Math.floor(r() * (Math.min(600, base.values.length) - 300 + 1));
    const at = Array.from({ length: EVENTS }, () => 6 + Math.floor(r() * (months - 12))).sort((a, b) => a - b);
    if (at.some((m, i) => i > 0 && m - at[i - 1]! < MIN_GAP)) continue;
    const start = base.start;
    const [y, mo] = start.split("-").map(Number) as [number, number];
    const month = (i: number) => {
      const n = y * 12 + mo - 1 + i;
      return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
    };
    return parsePuzzle({
      ...base,
      values: base.values.slice(0, months),
      events: at.map((m, i) => ({ label: `Event ${"ABCD"[i]}`, month: month(m), wiki: `Article ${i}` })),
    });
  }
}

const levels = playtest.levels.map((l) => parsePuzzle(l.puzzle));
const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const dailies = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "purrcession").map((p) => parsePuzzle(p.puzzle)));
const genRand = seeded(99);
const boards = [...levels, ...dailies, ...Array.from({ length: 60 }, () => generated(genRand, levels))];

const RUNS_PER_BOARD = 25;
type Tier = ReturnType<typeof ladderTier>;
function run(bot: Bot, set: Puzzle[] = boards) {
  const tiers: Record<Tier, number> = { missed: 0, cleared: 0, good: 0, great: 0, purrfect: 0 };
  let n = 0;
  set.forEach((p, b) => {
    const r = seeded(1000 + b);
    for (let k = 0; k < RUNS_PER_BOARD; k++) {
      tiers[ladderTier(play(p, bot, r))]++;
      n++;
    }
  });
  const share = (t: Tier[]) => t.reduce((s, x) => s + tiers[x], 0) / n;
  return { missed: share(["missed"]), goodPlus: share(["good", "great", "purrfect"]), purrfect: share(["purrfect"]), wins: 1 - share(["missed"]), tiers, n };
}

describe("Purrcession difficulty", () => {
  const results = Object.fromEntries(Object.entries(BOTS).map(([k, b]) => [k, run(b)]));
  const pct = (x: number) => `${(100 * x).toFixed(0)}%`.padStart(5);
  console.log(`\nPurrcession bots (${boards.length} boards x ${RUNS_PER_BOARD}):`);
  for (const [k, v] of Object.entries(results)) {
    console.log(`${k.padEnd(12)} knocked off ${pct(v.missed)}  cleared ${pct(v.tiers.cleared / v.n)}  good ${pct(v.tiers.good / v.n)}  great ${pct(v.tiers.great / v.n)}  purrfect ${pct(v.purrfect)}`);
  }
  const perLevel = levels.map((l) => run(BOTS.typical!, [l]));
  perLevel.forEach((t, i) => console.log(`level l${i + 1}: typical good+ ${pct(t.goodPlus)}, knocked off ${pct(t.missed)}`));
  dailies.forEach((d) => console.log(`daily ${d.series} ${d.start}: typical good+ ${pct(run(BOTS.typical!, [d]).goodPlus)}`));

  it("random pins are Knocked off at least 90% of the time, even reading the marks", () => {
    expect(results.random!.missed).toBeGreaterThanOrEqual(0.9);
    expect(results.blindReader!.missed).toBeGreaterThanOrEqual(0.9);
  });
  it("knowing only the era rarely reaches Good", () => {
    expect(results.naive!.goodPlus).toBeLessThanOrEqual(0.4);
  });
  it("a typical player is rarely Knocked off, reaches Good 40-70% of the time and is rarely Purrfect", () => {
    expect(results.typical!.missed).toBeLessThanOrEqual(0.1);
    expect(results.typical!.goodPlus).toBeGreaterThanOrEqual(0.4);
    expect(results.typical!.goodPlus).toBeLessThanOrEqual(0.7);
    expect(results.typical!.purrfect / results.typical!.wins).toBeLessThan(0.25);
  });
  it("reading the marks matters: the skipper does clearly worse than the typical player", () => {
    expect(results.typical!.goodPlus - results.skipper!.goodPlus).toBeGreaterThanOrEqual(0.1);
  });
  it("the levels get harder in order", () => {
    for (let i = 1; i < perLevel.length; i++) expect(perLevel[i]!.goodPlus).toBeLessThan(perLevel[i - 1]!.goodPlus);
  });
  it("a strong player nearly always wins, mostly Great, and Purrfect stays under 40%", () => {
    expect(results.strong!.wins).toBeGreaterThanOrEqual(0.95);
    expect(results.strong!.purrfect).toBeLessThan(0.4);
  });
});
