import { describe, expect, it } from "vitest";
import { FREE_REST_DAYS, type FreeDay, type FreeLevelRef, parseFreePicks, planFreeLevels } from "./freeLevel";

/** A small seeded generator (mulberry32), so runs repeat. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Like the real library: 24 games of 3 levels, but one with 12. Each day's three move on through the games.
const GAMES = Array.from({ length: 24 }, (_, i) => `game-${i}`);
const LEVELS: FreeLevelRef[] = GAMES.flatMap((game, i) => Array.from({ length: i === 5 ? 12 : 3 }, (_, n) => ({ game, level: `l${n + 1}` })));
const queue = (length: number): FreeDay[] =>
  Array.from({ length }, (_, i) => ({
    puzzleNumber: i + 1,
    queued: new Date(Date.UTC(2027, 0, 1) + i * 1000).toISOString().replace(".000", ""),
    games: [0, 1, 2].map((s) => GAMES[(i * 3 + s) % GAMES.length]!),
  }));
const plan = (days: FreeDay[], picks = {}, today = 0, seed = 1, levels = LEVELS) => planFreeLevels({ days, levels, picks, today, rng: seeded(seed) });
const gameOf = (key: string) => key.split("/")[0]!;

describe("planFreeLevels", () => {
  it("keeps every rule through a whole run of the library, whatever the draw", () => {
    const days = queue(LEVELS.length);
    for (let seed = 1; seed <= 25; seed++) {
      const { picks, changes } = plan(days, {}, 0, seed);
      const keys = days.map((d) => picks[d.queued]!);
      expect(changes).toHaveLength(days.length);
      keys.forEach((key, i) => expect(days[i]!.games).not.toContain(gameOf(key)));
      // The last few days can run out of games that aren't in the day's three; until then no level comes twice.
      const fresh = keys.slice(0, -6);
      expect(new Set(fresh).size).toBe(fresh.length);
      const close = fresh.filter((key, i) => fresh.slice(Math.max(0, i - FREE_REST_DAYS), i).some((k) => gameOf(k) === gameOf(key)));
      expect(close).toEqual([]);
    }
  });

  it("changes nothing when run again, or when days join the end", () => {
    const days = queue(40);
    const { picks } = plan(days);
    expect(plan(days, picks, 0, 2)).toEqual({ picks, changes: [] });
    const longer = plan(queue(45), picks, 39, 2);
    expect(longer.changes.map((c) => c.puzzleNumber)).toEqual([41, 42, 43, 44, 45]);
  });

  it("redraws later days that no longer fit, and never today or before", () => {
    const days = queue(20);
    const { picks } = plan(days);
    const clash = days.map((d) => (d.puzzleNumber === 8 || d.puzzleNumber === 12 ? { ...d, games: [gameOf(picks[d.queued]!), "x", "y"] } : d));
    const next = plan(clash, picks, 8, 2);
    expect(next.picks[days[7]!.queued]).toBe(picks[days[7]!.queued]);
    expect(next.changes).toContainEqual({ puzzleNumber: 12, reason: "breaks a rule" });
    expect(next.changes.every((c) => c.puzzleNumber > 8)).toBe(true);
    // A level taken out of the library.
    const gone = picks[days[14]!.queued]!;
    const without = LEVELS.filter((l) => `${l.game}/${l.level}` !== gone);
    expect(plan(days, picks, 8, 2, without).changes).toContainEqual({ puzzleNumber: 15, reason: "unknown level" });
  });
});

it("parseFreePicks rejects anything that isn't level keys by queued time", () => {
  const good = { picks: { "2026-12-16T00:01:00Z": "fat-cat/l2" } };
  expect(parseFreePicks(good)).toEqual(good.picks);
  for (const bad of [null, {}, { picks: [] }, { picks: { today: "fat-cat/l2" } }, { picks: { "2026-12-16T00:01:00Z": "../x" } }]) {
    expect(() => parseFreePicks(bad)).toThrow();
  }
});
