import { latestPublishablePuzzleNumber } from "./day";

/**
 * Which days a build publishes: the one place that decides it, so new tiers
 * (a dev build that browses future days, say) extend this and nothing else.
 *
 * - `production` (purrhaps.io, and any build that doesn't say otherwise):
 *   today plus PUBLISH_AHEAD_DAYS, so answers never go out early.
 * - `staging` (staging.purrhaps.io, NEXT_PUBLIC_SITE_ENV=staging) and `all` (local
 *   checks and e2e): every queued day, for testing.
 */
export type PublishTier = "production" | "staging" | "all";

/** Publish tomorrow too, so a late deploy never leaves midnight without a game. */
export const PUBLISH_AHEAD_DAYS = 1;

/** The tier a build runs as, from NEXT_PUBLIC_SITE_ENV. Anything unknown is production: unpublished days stay hidden. */
export function publishTierOf(siteEnv: string | undefined): PublishTier {
  return siteEnv === "staging" ? "staging" : "production";
}

/** The last day number a tier may publish at `now`, or null for every queued day. */
export function publishCutoff(tier: PublishTier, now: Date = new Date()): number | null {
  return tier === "production" ? latestPublishablePuzzleNumber(now, PUBLISH_AHEAD_DAYS) : null;
}

/** The days a build publishes, in order. */
export function publishedDays<T extends { puzzleNumber: number }>(schedule: readonly T[], cutoff: number | null): T[] {
  return cutoff === null ? [...schedule] : schedule.filter((d) => d.puzzleNumber <= cutoff);
}
