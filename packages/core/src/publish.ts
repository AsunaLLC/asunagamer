import { puzzleNumberAt, puzzleStartsAt } from "./day";

/**
 * Which days a build publishes, and when production must deploy: the one place
 * that decides both, so new tiers extend this and nothing else.
 *
 * - `production` (purrhaps.io, and any build that doesn't say otherwise):
 *   today, plus tomorrow only in its release window (the last
 *   RELEASE_LEAD_HOURS before it unlocks). Nothing later ever ships, so a
 *   day's answers are public for at most that long before it starts.
 * - `staging` (staging.purrhaps.io, NEXT_PUBLIC_SITE_ENV=staging) and `all`
 *   (local checks and e2e): every queued day, for testing.
 */
export type PublishTier = "production" | "staging" | "all";

/**
 * Tomorrow joins production builds this long before it unlocks at midnight
 * Pacific (16:00 Seattle time, when the old once-a-day deploy published it).
 */
export const RELEASE_LEAD_HOURS = 8;

/**
 * Tomorrow must be live on purrhaps.io this long before midnight Pacific, or the
 * health check fails, leaving this much time to deploy by hand.
 */
export const RELEASE_DEADLINE_HOURS = 4;

const HOUR_MS = 3_600_000;

/** The tier a build runs as, from NEXT_PUBLIC_SITE_ENV. Anything unknown is production: unpublished days stay hidden. */
export function publishTierOf(siteEnv: string | undefined): PublishTier {
  return siteEnv === "staging" ? "staging" : "production";
}

/** Whether `now` is inside tomorrow's release window. */
export function inReleaseWindow(now: Date = new Date()): boolean {
  const tomorrow = puzzleNumberAt(now) + 1;
  return now.getTime() >= puzzleStartsAt(tomorrow).getTime() - RELEASE_LEAD_HOURS * HOUR_MS;
}

/** Whether tomorrow must already be live at `now` (its deadline has passed). */
export function releaseDue(now: Date = new Date()): boolean {
  const tomorrow = puzzleNumberAt(now) + 1;
  return now.getTime() >= puzzleStartsAt(tomorrow).getTime() - RELEASE_DEADLINE_HOURS * HOUR_MS;
}

/** The last day number a tier may publish at `now`, or null for every queued day. */
export function publishCutoff(tier: PublishTier, now: Date = new Date()): number | null {
  if (tier !== "production") return null;
  const today = puzzleNumberAt(now);
  return inReleaseWindow(now) ? today + 1 : today;
}

/** The days a build publishes, in order. */
export function publishedDays<T extends { puzzleNumber: number }>(schedule: readonly T[], cutoff: number | null): T[] {
  return cutoff === null ? [...schedule] : schedule.filter((d) => d.puzzleNumber <= cutoff);
}

/** What a scheduled production run sees before deciding to deploy. */
export interface ReleaseState {
  now: Date;
  /** Which day numbers purrhaps.io serves a manifest for right now. */
  served: (n: number) => boolean;
  /** How many days the queue on `main` holds (days #1..queued). */
  queued: number;
  /** The commit purrhaps.io runs (the `production` branch) and `main`'s head. */
  productionSha: string;
  mainSha: string;
}

/**
 * Whether a scheduled production run should deploy `main` now. Runs are
 * spread across tomorrow's release window and each skips finished work, so a
 * late, skipped or failed run is covered by the next one, and `main` still
 * ships once a day (the first run that finds tomorrow missing).
 */
export function releasePlan(s: ReleaseState): { deploy: boolean; reason: string } {
  const today = puzzleNumberAt(s.now);
  const target = publishCutoff("production", s.now) ?? today;
  // Before Day 1, today is 0: no such day to deploy.
  const missing = [today, target].filter((n, i, all) => all.indexOf(n) === i && n >= 1 && n <= s.queued && !s.served(n));
  if (missing.length > 0) return { deploy: true, reason: `#${missing.join(", #")} queued but not live` };
  if (target > s.queued && s.productionSha !== s.mainSha) {
    return { deploy: true, reason: `#${target} isn't queued; shipping main so it goes out as soon as it is` };
  }
  if (target > s.queued) return { deploy: false, reason: `#${target} isn't queued yet (main is already live)` };
  if (target === today) return { deploy: false, reason: `#${today} is live; #${today + 1}'s window hasn't opened` };
  return { deploy: false, reason: `#${today} and #${target} are live` };
}
