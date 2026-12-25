/**
 * Plans which three games play on each upcoming day, before anyone writes the
 * puzzles. Deterministic: the same queue and settings always give the same plan.
 *
 *   pnpm plan [--fixed <n>] [--through <n>] [--cap <game>=<plays>]...
 *
 * Days #1–#<fixed> are taken as they are queued in content/daily/ (default:
 * every queued day); the plan fills #<fixed + 1>–#<through>. In order of
 * priority it:
 *   1. never repeats a day's set of three games (in any order), and keeps the
 *      `pnpm mewtex check` rules: three mechanic families a day, the cooldown,
 *      only schedulable games; plus the ledger's spacing (APART);
 *   2. makes the shortest gap between two plays of the same game, counting
 *      only gaps that end on a planned day, as long as possible;
 *   3. spreads plays fairly: every schedulable game plays at least once in the
 *      plan, and plays over #1–#<through> are as even as possible;
 *   4. evens out the remaining gaps (fewest shortest gaps first).
 * Within a day, quick games go first and long or fiddly ones last.
 *
 * It prints the plan, then each game's plays and gaps. Days already queued
 * past --fixed are compared with the plan.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseQueuedDay, scheduleDays } from "../packages/core/src/index";
import { root } from "./content-lib";

/** Most plays a game may get in the plan, where its fresh content is limited: `--cap sell-the-mews=1`. */
const PLAN_CAPS: Record<string, number> = Object.fromEntries(
  process.argv.flatMap((a, i) => (process.argv[i - 1] === "--cap" ? [a.split("=")] : [])).map(([g, n]) => {
    if (!g || !Number.isInteger(Number(n)) || Number(n) < 0) throw new Error(`--cap ${g}=${n}: expects <game>=<plays>`);
    return [g, Number(n)];
  }),
);

/**
 * Slot weight: 1 = quick warm-up, 2 = a solid middle, 3 = long or fiddly
 * (a physics table, a hidden walk, a stock story). A day plays light to heavy.
 */
const WEIGHT: Record<string, number> = {
  "time-warp": 1, ranked: 1, "fat-cat": 1, "price-check": 1, "odd-one-out": 1, "common-thread": 1, littermates: 1,
  "wiki-pulse": 1, curiosity: 1, purrlap: 2, "tabby-of-contents": 2, "shedding-season": 2, "shelf-esteem": 2,
  purrcession: 2, "flip-stack": 2, "biscuit-beat": 2, "milk-measure": 2, purrjury: 3, "snug-fit": 3, "leap-tiles": 3,
  catwalk: 3, ricochet: 3, slippurry: 3, "sell-the-mews": 3,
};

const SCHEDULABLE = new Set(["testing", "live", "fix"]);
/** Games that never play within APART_DAYS of each other (docs/game-ledger.json, Purrcession's notes). */
const APART: readonly [string, string][] = [["purrcession", "time-warp"], ["purrcession", "wiki-pulse"]];
const APART_DAYS = 7;
/** As in scripts/mewtex.ts (importing it would run its command line). */
const COOLDOWN_DAYS = 2;
const SEEDS = 400;
const NODE_BUDGET = 20_000;

interface Ledger { id: string; status: string; mechanic: string }

function arg(name: string): number | null {
  const i = process.argv.indexOf(name);
  if (i === -1) return null;
  const n = Number(process.argv[i + 1]);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${name} expects a positive integer`);
  return n;
}

/** Each queued day's games, in play order (a day's `order` can place it ahead of its file name). */
function readQueue(): string[][] {
  const dir = join(root, "content/daily");
  const days = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => parseQueuedDay(JSON.parse(readFileSync(join(dir, f), "utf8")), f));
  return scheduleDays(days).map((d) => d.puzzles.map((p) => p.game));
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const trioKey = (games: readonly string[]) => [...games].sort().join("+");

interface Plan { days: string[][]; score: number[] }

/** Lower is better, compared element by element. */
function scorePlan(all: string[][], fixed: number, games: string[]): number[] {
  const plays = new Map(games.map((g) => [g, [] as number[]]));
  all.forEach((day, i) => day.forEach((g) => plays.get(g)?.push(i + 1)));
  const gaps: number[] = [];
  let squares = 0;
  for (const days of plays.values()) {
    squares += days.length ** 2;
    for (let i = 1; i < days.length; i++) if (days[i]! > fixed) gaps.push(days[i]! - days[i - 1]!);
  }
  gaps.sort((a, b) => a - b);
  // Longest shortest gap, then fairness, then the sorted gaps from the shortest up.
  return [-gaps[0]!, squares, ...gaps.map((g) => -g)];
}

const better = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
};

/** Every plan with every gap at least `gap`, searched depth-first from `seed`; the best one found. */
function search(fixedDays: string[][], through: number, games: string[], family: Map<string, string>, gap: number, seed: number): Plan | null {
  const rand = mulberry32(seed);
  const fixed = fixedDays.length;
  const last = new Map<string, number>();
  const count = new Map<string, number>(games.map((g) => [g, 0]));
  const planned = new Map<string, number>(games.map((g) => [g, 0]));
  fixedDays.forEach((day, i) => day.forEach((g) => { last.set(g, i + 1); count.set(g, (count.get(g) ?? 0) + 1); }));
  const used = new Set(fixedDays.map(trioKey));
  const days: string[][] = [];
  const noise = new Map(games.map((g) => [g, rand()]));
  // Half the seeds try the least-played games first, half the longest-rested.
  const byCount = seed % 2 === 0;
  let best: Plan | null = null;
  let nodes = 0;

  /** Plays a game could still get from day `from` on. */
  const capacity = (g: string, from: number) => {
    const first = Math.max(from, (last.get(g) ?? -Infinity) + gap);
    const room = first > through ? 0 : Math.floor((through - first) / gap) + 1;
    return Math.min(room, (PLAN_CAPS[g] ?? Infinity) - planned.get(g)!);
  };

  const step = (d: number): void => {
    if (++nodes > NODE_BUDGET) return;
    if (d > through) {
      const all = [...fixedDays, ...days];
      const score = scorePlan(all, fixed, games);
      if (!best || better(score, best.score)) best = { days: days.map((x) => [...x]), score };
      return;
    }
    // Enough room left for every slot, and for every game's first play.
    const slots = (through - d + 1) * 3;
    if (games.reduce((s, g) => s + capacity(g, d), 0) < slots) return;
    if (games.some((g) => planned.get(g) === 0 && (PLAN_CAPS[g] ?? 1) > 0 && capacity(g, d) === 0)) return;
    const eligible = games
      .filter((g) => (last.get(g) ?? -Infinity) + gap <= d && capacity(g, d) > 0)
      .sort((a, b) => (byCount ? count.get(a)! - count.get(b)! : 0) || (last.get(a) ?? 0) - (last.get(b) ?? 0) || count.get(a)! - count.get(b)! || noise.get(a)! - noise.get(b)!);
    for (let i = 0; i < eligible.length; i++) {
      for (let j = i + 1; j < eligible.length; j++) {
        for (let k = j + 1; k < eligible.length; k++) {
          const trio = [eligible[i]!, eligible[j]!, eligible[k]!];
          if (new Set(trio.map((g) => family.get(g))).size < 3 || used.has(trioKey(trio))) continue;
          const near = (g: string) => trio.includes(g) || d - (last.get(g) ?? -Infinity) < APART_DAYS;
          if (APART.some(([a, b]) => (trio.includes(a) && near(b)) || (trio.includes(b) && near(a)))) continue;
          const saved = trio.map((g) => last.get(g));
          trio.forEach((g) => { last.set(g, d); count.set(g, count.get(g)! + 1); planned.set(g, planned.get(g)! + 1); });
          used.add(trioKey(trio));
          days.push(trio);
          step(d + 1);
          days.pop();
          used.delete(trioKey(trio));
          trio.forEach((g, n) => {
            if (saved[n] === undefined) last.delete(g); else last.set(g, saved[n]!);
            count.set(g, count.get(g)! - 1);
            planned.set(g, planned.get(g)! - 1);
          });
          if (nodes > NODE_BUDGET) return;
        }
      }
    }
  };
  step(fixed + 1);
  return best;
}

function main(): void {
  const ledger = (JSON.parse(readFileSync(join(root, "docs/game-ledger.json"), "utf8")) as { entries: Ledger[] }).entries;
  const family = new Map(ledger.map((e) => [e.id, e.mechanic]));
  const games = ledger.filter((e) => SCHEDULABLE.has(e.status)).map((e) => e.id).sort();
  const queue = readQueue();
  const fixed = arg("--fixed") ?? queue.length;
  const through = arg("--through") ?? 30;
  if (fixed > queue.length) throw new Error(`--fixed ${fixed}: only ${queue.length} days are queued`);
  if (through <= fixed) throw new Error("--through must be after --fixed");
  const fixedDays = queue.slice(0, fixed);

  let plan: Plan | null = null;
  let gap = 0;
  // Three plays a day: no gap can beat one play of every game in turn.
  for (gap = Math.ceil(games.length / 3) + 1; gap > COOLDOWN_DAYS && !plan; gap--) {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const found = search(fixedDays, through, games, family, gap, seed);
      if (found && (!plan || better(found.score, plan.score))) plan = found;
    }
  }
  if (!plan) throw new Error("no plan keeps the cooldown");
  const days = plan.days.map((d) => [...d].sort((a, b) => (WEIGHT[a] ?? 2) - (WEIGHT[b] ?? 2) || a.localeCompare(b)));

  const out: string[] = [`Plan for #${fixed + 1}–#${through} (#1–#${fixed} as queued). Shortest new gap: ${-plan.score[0]!} days.`, ""];
  out.push("| Day | Slot 1 | Slot 2 | Slot 3 |", "| --- | --- | --- | --- |");
  days.forEach((d, i) => {
    const n = fixed + 1 + i;
    const queued = queue[n - 1];
    const note = queued ? (trioKey(queued) === trioKey(d) ? "" : `  (queued: ${queued.join(", ")})`) : "";
    out.push(`| #${n} | ${d.join(" | ")} |${note}`);
  });

  const all = [...fixedDays, ...days];
  out.push("", "| Game | #1–#" + fixed + " | Planned | Total | Days | Gaps | Min gap | Avg gap |", "| --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const g of games) {
    const on = all.flatMap((d, i) => (d.includes(g) ? [i + 1] : []));
    const gaps = on.slice(1).map((n, i) => n - on[i]!);
    const before = on.filter((n) => n <= fixed).length;
    const min = gaps.length ? Math.min(...gaps) : "-";
    const avg = gaps.length ? (gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(1) : "-";
    out.push(`| ${g} | ${before} | ${on.length - before} | ${on.length} | ${on.join(", ")} | ${gaps.join(", ") || "-"} | ${min} | ${avg} |`);
  }
  const triosOk = new Set(all.map(trioKey)).size === all.length;
  out.push("", `Every day's trio is unique: ${triosOk ? "yes" : "NO"}.`);
  console.log(out.join("\n"));
  if (!triosOk) process.exit(1);
}

main();
