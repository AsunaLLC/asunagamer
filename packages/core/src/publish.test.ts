import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { puzzleNumberAt, puzzleStartsAt } from "./day";
import {
  inReleaseWindow,
  publishCutoff,
  publishedDays,
  publishTierOf,
  RELEASE_DEADLINE_HOURS,
  RELEASE_LEAD_HOURS,
  releaseDue,
  releasePlan,
  type ReleaseState,
} from "./publish";

const queue = Array.from({ length: 30 }, (_, i) => ({ puzzleNumber: i + 1 }));
const HOUR = 3_600_000;
const at = (iso: string) => new Date(iso);

describe("which days a build publishes", () => {
  it("publishes tomorrow on production only in its release window", () => {
    const tier = publishTierOf(undefined);
    expect(tier).toBe("production");
    // #6 unlocks 2026-12-29T08:00Z (midnight PST); its window opens 8 hours before.
    expect(publishedDays(queue, publishCutoff(tier, at("2026-12-28T23:59:59Z"))).map((d) => d.puzzleNumber)).toEqual([
      1, 2, 3, 4, 5,
    ]);
    expect(publishCutoff(tier, at("2026-12-29T00:00:00Z"))).toBe(6);
    expect(publishCutoff(tier, at("2026-12-29T07:59:59Z"))).toBe(6);
    // After midnight #6 is today and #7's window hasn't opened: never two days ahead.
    expect(publishCutoff(tier, at("2026-12-29T08:00:00Z"))).toBe(6);
  });

  it("treats any site env other than staging as production", () => {
    expect(publishTierOf("")).toBe("production");
    expect(publishTierOf("prod")).toBe("production");
  });

  it("publishes every queued day on staging and for local checks", () => {
    const now = at("2026-12-28T20:00:00Z");
    expect(publishedDays(queue, publishCutoff(publishTierOf("staging"), now))).toHaveLength(30);
    expect(publishedDays(queue, publishCutoff("all", now))).toHaveLength(30);
  });

  it("follows Seattle's clock changes: the window and deadline track midnight Pacific", () => {
    // Summer (PDT): midnight is 07:00Z.
    const summer = puzzleNumberAt(at("2027-07-01T12:00:00Z"));
    expect(puzzleStartsAt(summer).toISOString()).toBe("2027-07-01T07:00:00.000Z");
    expect(inReleaseWindow(at("2027-06-30T22:59:59Z"))).toBe(false);
    expect(inReleaseWindow(at("2027-06-30T23:00:00Z"))).toBe(true);
    expect(releaseDue(at("2027-07-01T02:59:59Z"))).toBe(false);
    expect(releaseDue(at("2027-07-01T03:00:00Z"))).toBe(true);
    // Spring forward (2027-03-14) and fall back (2027-11-07) nights.
    expect(puzzleStartsAt(puzzleNumberAt(at("2027-03-15T12:00:00Z"))).toISOString()).toBe("2027-03-15T07:00:00.000Z");
    expect(inReleaseWindow(at("2027-03-14T22:59:59Z"))).toBe(false);
    expect(inReleaseWindow(at("2027-03-14T23:00:00Z"))).toBe(true);
    expect(puzzleStartsAt(puzzleNumberAt(at("2027-11-08T12:00:00Z"))).toISOString()).toBe("2027-11-08T08:00:00.000Z");
    expect(inReleaseWindow(at("2027-11-07T23:59:59Z"))).toBe(false);
    expect(inReleaseWindow(at("2027-11-08T00:00:00Z"))).toBe(true);
  });
});

/** The scheduled runs of production.yml, as [hour, minute] UTC pairs. */
function releaseRuns(): [number, number][] {
  const yml = readFileSync(new URL("../../../.github/workflows/production.yml", import.meta.url), "utf8");
  const runs: [number, number][] = [];
  for (const m of yml.matchAll(/cron:\s*"(\d+) ([\d,]+) \* \* \*"/g)) {
    for (const h of m[2]!.split(",")) runs.push([Number(h), Number(m[1])]);
  }
  return runs;
}

const RUNS = releaseRuns();
const nights = new Map<number, Date[]>();

/** Scheduled run instants for the night before day `n` unlocks, in time order (cached). */
function runsBefore(n: number): Date[] {
  const cached = nights.get(n);
  if (cached) return cached;
  const start = puzzleStartsAt(n).getTime();
  const runs = RUNS
    .map(([h, m]) => {
      // The UTC instant with that clock time in the 24 hours before midnight Pacific.
      const d = new Date(start);
      d.setUTCHours(h, m, 0, 0);
      let t = d.getTime();
      while (t >= start) t -= 24 * HOUR;
      while (t < start - 24 * HOUR) t += 24 * HOUR;
      return new Date(t);
    })
    .sort((a, b) => a.getTime() - b.getTime());
  nights.set(n, runs);
  return runs;
}

/** Play one night: runs (some dropped, all delayed, some failing) until midnight. Returns when tomorrow went live. */
function night(n: number, opts: { delayHours?: number; dropped?: number[]; failing?: number[] } = {}): Date | null {
  const served = new Set([n - 1]);
  let production = "old";
  let liveAt: Date | null = null;
  runsBefore(n).forEach((scheduled, i) => {
    if (opts.dropped?.includes(i)) return;
    const now = new Date(scheduled.getTime() + (opts.delayHours ?? 0) * HOUR);
    const state: ReleaseState = { now, served: (d) => served.has(d), queued: 100_000, productionSha: production, mainSha: "main" };
    if (!releasePlan(state).deploy || opts.failing?.includes(i)) return;
    const cutoff = publishCutoff("production", now)!;
    for (let d = 1; d <= cutoff; d++) served.add(d);
    production = "main";
    if (served.has(n) && !liveAt) liveAt = now;
  });
  return liveAt;
}

// Year-long replays (about 0.1 s each locally): a wide margin for slow, busy CI runners.
describe("scheduled production runs", { timeout: 60_000 }, () => {
  const LONG_QUEUE = 100_000;
  const firstDay = puzzleNumberAt(at("2027-01-01T20:00:00Z"));
  const everyNightOf2027 = Array.from({ length: 365 }, (_, i) => firstDay + i);
  const inTime = (n: number, live: Date | null) => live !== null && live.getTime() < puzzleStartsAt(n).getTime();

  it("runs before midnight Pacific, most inside the window; one outside it only skips, all year", () => {
    for (const n of everyNightOf2027) {
      const runs = runsBefore(n);
      for (const run of runs) expect(puzzleNumberAt(run), run.toISOString()).toBe(n - 1);
      const outside = runs.filter((r) => !inReleaseWindow(r));
      expect(runs.length - outside.length, `#${n}`).toBeGreaterThanOrEqual(7);
      for (const run of outside) {
        const plan = releasePlan({ now: run, served: (d) => d < n, queued: LONG_QUEUE, productionSha: "a", mainSha: "b" });
        expect(plan.deploy, run.toISOString()).toBe(false);
      }
    }
  });

  it("ships main once a night when runs are on time: the first run deploys, the rest skip", () => {
    const n = firstDay;
    const runs = runsBefore(n);
    const served = new Set([n - 1]);
    const plans = runs.map((now) => {
      const plan = releasePlan({ now, served: (d) => served.has(d), queued: LONG_QUEUE, productionSha: "x", mainSha: "main" });
      if (plan.deploy) served.add(n);
      return plan.deploy;
    });
    expect(plans.filter(Boolean)).toHaveLength(1);
    expect(plans.indexOf(true)).toBe(runs.findIndex((r) => inReleaseWindow(r)));
  });

  it("still goes live before midnight when every run starts 6.5 hours late, all year", () => {
    for (const n of everyNightOf2027) expect(inTime(n, night(n, { delayHours: 6.5 })), `#${n}`).toBe(true);
  });

  it("still goes live before midnight when all but the last run are dropped or fail", () => {
    const last = RUNS.length - 1;
    const others = Array.from({ length: last }, (_, i) => i);
    for (const n of everyNightOf2027) {
      expect(inTime(n, night(n, { dropped: others })), `#${n} dropped`).toBe(true);
      expect(inTime(n, night(n, { failing: others })), `#${n} failing`).toBe(true);
    }
  });

  it("has a deadline that leaves time to act and that the runs beat", () => {
    expect(RELEASE_DEADLINE_HOURS).toBeLessThan(RELEASE_LEAD_HOURS);
    for (const n of everyNightOf2027) {
      const runs = runsBefore(n);
      const deadline = puzzleStartsAt(n).getTime() - RELEASE_DEADLINE_HOURS * HOUR;
      expect(runs.filter((r) => r.getTime() < deadline).length, `#${n}`).toBeGreaterThanOrEqual(2);
      expect(runs.filter((r) => r.getTime() >= deadline).length, `#${n}`).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("releasePlan", () => {
  const now = at("2026-12-29T02:00:00Z"); // 18:00 PST: #5 today, #6 in its window
  const base: ReleaseState = { now, served: (d) => d <= 5, queued: 30, productionSha: "a", mainSha: "a" };

  it("deploys when tomorrow is queued but not live, and skips once it is", () => {
    expect(releasePlan(base)).toMatchObject({ deploy: true });
    expect(releasePlan({ ...base, served: (d) => d <= 6 })).toMatchObject({ deploy: false });
  });

  it("deploys when today itself is missing (a run that slipped past midnight)", () => {
    expect(releasePlan({ ...base, now: at("2026-12-29T09:00:00Z"), served: (d) => d <= 5 })).toMatchObject({ deploy: true });
  });

  it("outside the window it only checks today", () => {
    expect(releasePlan({ ...base, now: at("2026-12-28T12:00:00Z") })).toMatchObject({ deploy: false });
  });

  it("before Day 1 there's no day to deploy, except Day 1 itself in its window", () => {
    const before = puzzleStartsAt(1).getTime();
    expect(releasePlan({ ...base, now: new Date(before - 12 * HOUR), served: () => false })).toMatchObject({ deploy: false });
    expect(releasePlan({ ...base, now: new Date(before - 2 * HOUR), served: () => false })).toMatchObject({ deploy: true });
  });

  it("when the queue ends, ships main once and then waits", () => {
    expect(releasePlan({ ...base, queued: 5, mainSha: "b" })).toMatchObject({ deploy: true });
    expect(releasePlan({ ...base, queued: 5 })).toMatchObject({ deploy: false });
  });
});
