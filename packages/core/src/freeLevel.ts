/**
 * The day's free random game: one level, the same for everyone, for players
 * without Premium. Every day's pick is chosen ahead and saved in the private
 * content repo (`content/free.json`, by `pnpm free-games`), because this code
 * is public: picks worked out from the date here would give away later days.
 *
 * The rules, strictest first:
 *   1. never one of that day's three games;
 *   2. every level is used before any is used again;
 *   3. a game rests FREE_REST_DAYS days between two picks;
 *   4. not a game from the day before's or the day after's three.
 * A rule gives way only when nothing could satisfy it.
 */
import { levelKey } from "./levels";

/** Days a game sits out after it was the free random game. */
export const FREE_REST_DAYS = 5;

export interface FreeDay {
  puzzleNumber: number;
  /** The day's permanent id: its `queued` time. */
  queued: string;
  games: readonly string[];
}

export interface FreeLevelRef {
  game: string;
  level: string;
}

/** Level keys (`fat-cat/l2`) by each day's `queued` time. */
export type FreePicks = Record<string, string>;

export interface FreePlanChange {
  puzzleNumber: number;
  reason: "missing" | "unknown level" | "breaks a rule";
}

export interface FreePlan {
  picks: FreePicks;
  /** Days whose pick is new. Empty when `picks` already covers the queue. */
  changes: FreePlanChange[];
}

/** `content/free.json`: `{ "picks": { "<queued>": "<game-id>/<level-id>" } }`. Whether the levels exist is checked by `planFreeLevels`. */
export function parseFreePicks(json: unknown): FreePicks {
  const picks = typeof json === "object" && json !== null ? (json as { picks?: unknown }).picks : undefined;
  if (typeof picks !== "object" || picks === null || Array.isArray(picks)) throw new Error("free.json must have a picks object");
  for (const [queued, key] of Object.entries(picks)) {
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(queued) || typeof key !== "string" || !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(key)) {
      throw new Error(`free.json has a malformed pick for ${queued}`);
    }
  }
  return picks as FreePicks;
}

/**
 * A pick for every day. Good picks are kept; missing ones, and later ones that
 * no longer fit (the queue or the levels changed), are drawn with `rng`. Days
 * up to `today` keep theirs whatever changed: people are playing them.
 */
export function planFreeLevels(opts: {
  days: readonly FreeDay[];
  levels: readonly FreeLevelRef[];
  picks: FreePicks;
  today: number;
  /** Uniform in [0, 1). */
  rng: () => number;
}): FreePlan {
  const { days, levels, today, rng } = opts;
  const known = new Map(levels.map((l) => [levelKey(l.game, l.level), l]));
  const uses = new Map([...known.keys()].map((key) => [key, 0]));
  const lastDay = new Map<string, number>();
  const picks: FreePicks = {};
  const changes: FreePlanChange[] = [];

  for (const [i, day] of days.entries()) {
    const allowed = candidates(i);
    const saved = opts.picks[day.queued];
    let key = saved;
    const reason =
      saved === undefined ? "missing"
      : !known.has(saved) ? (day.puzzleNumber <= today ? null : "unknown level")
      : day.puzzleNumber > today && !allowed.some((l) => levelKey(l.game, l.level) === saved) ? "breaks a rule"
      : null;
    if (reason) {
      const drawn = draw(allowed);
      if (!drawn) continue; // no levels at all
      key = levelKey(drawn.game, drawn.level);
      changes.push({ puzzleNumber: day.puzzleNumber, reason });
    }
    picks[day.queued] = key!;
    uses.set(key!, (uses.get(key!) ?? 0) + 1);
    lastDay.set(key!.split("/")[0]!, day.puzzleNumber);
  }
  return { picks, changes };

  /** The levels day `i` may have, by the rules above. */
  function candidates(i: number): FreeLevelRef[] {
    const day = days[i]!;
    const near = new Set([...(days[i - 1]?.games ?? []), ...(days[i + 1]?.games ?? [])]);
    let left = levels.filter((l) => !day.games.includes(l.game));
    const least = Math.min(...left.map(usesOf));
    left = left.filter((l) => usesOf(l) === least);
    left = prefer(left, (l) => day.puzzleNumber - (lastDay.get(l.game) ?? Number.NEGATIVE_INFINITY) > FREE_REST_DAYS);
    return prefer(left, (l) => !near.has(l.game));
  }

  /**
   * A random game, then a random level of it. Games with more unused levels
   * are likelier, so a big library isn't left to play out back to back.
   */
  function draw(allowed: readonly FreeLevelRef[]): FreeLevelRef | undefined {
    const byGame = new Map<string, FreeLevelRef[]>();
    for (const l of allowed) byGame.set(l.game, [...(byGame.get(l.game) ?? []), l]);
    const weighted = [...byGame.values()].map((ls) => ({ ls, weight: ls.length ** 2 }));
    let at = rng() * weighted.reduce((sum, g) => sum + g.weight, 0);
    const game = weighted.find((g) => (at -= g.weight) < 0) ?? weighted.at(-1);
    return game?.ls[Math.floor(rng() * game.ls.length)];
  }

  function usesOf(l: FreeLevelRef): number {
    return uses.get(levelKey(l.game, l.level))!;
  }
}

function prefer<T>(items: T[], keep: (item: T) => boolean): T[] {
  const kept = items.filter(keep);
  return kept.length ? kept : items;
}
