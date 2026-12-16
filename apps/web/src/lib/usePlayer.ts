import {
  type CatalogDay,
  computePersonalStats,
  computeStats,
  type DailyManifest,
  MemoryStore,
  msUntilNextPuzzle,
  type ScheduledPuzzle,
} from "@purrhaps/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { startAccount } from "./account";
import { fetchCatalog, recheckCatalog } from "./cdn";
import { currentPuzzleNumber, parseRequestedPuzzleNumber } from "./day";
import { getProfile, PROFILE_KEY } from "./profile";
import { getResultStore, getStorage } from "./storage";
import { useResultsChanged } from "./sync";

type Screen = "landing" | "play" | "browse";

/** Puzzles by day, in slot order. */
type Schedule = Map<number, ScheduledPuzzle[]>;

function readPlayer(screen: Screen, schedule: Schedule) {
  const today = currentPuzzleNumber();
  const puzzleNumber = screen === "play" ? parseRequestedPuzzleNumber(window.location.search) ?? today : today;
  const store = getResultStore();
  const results = store.all();
  const scheduled = store.forgetStale([...schedule.values()].flat());
  const personal = computePersonalStats(scheduled, today);
  const allStats = computeStats(results, today);
  // Queue changes can move a result to another day. Only current days count for streaks.
  allStats.currentStreak = personal.stats.currentStreak;
  allStats.maxStreak = personal.stats.maxStreak;
  allStats.daysCompleted = personal.stats.daysCompleted;
  return {
    today,
    puzzleNumber,
    personal,
    allStats,
    history: results.sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt)),
    /** Finished puzzles on the current queue. */
    finished: scheduled.length,
    solved: scheduled.filter((r) => r.outcome === "won").length,
    profile: getProfile(),
    persistent: !(getStorage() instanceof MemoryStore),
  };
}

export type PlayerState = ReturnType<typeof readPlayer>;

function slotsOf(day: { puzzleNumber: number; puzzles: readonly { slot: number; puzzleId: string }[] }): ScheduledPuzzle[] {
  return day.puzzles.map(({ slot, puzzleId }) => ({ puzzleNumber: day.puzzleNumber, slot, puzzleId }));
}

/** The player's profile, results and stats. Browser only: everything is read in effects. */
export function usePlayer(screen: Screen) {
  const [player, setPlayer] = useState<PlayerState | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const schedule = useRef<Schedule>(new Map());
  const active = useRef<DailyManifest | null>(null);
  const refresh = useCallback((manifest?: DailyManifest) => {
    if (manifest) active.current = manifest;
    // The loaded manifest takes precedence if a deploy occurs between requests.
    if (active.current) schedule.current.set(active.current.puzzleNumber, slotsOf(active.current));
    setPlayer(readPlayer(screen, schedule.current));
  }, [screen]);

  // Signed-in players: sync with the account, and re-read when it brings results in.
  const reread = useCallback(() => refresh(), [refresh]);
  useResultsChanged(reread);
  useEffect(() => startAccount(), []);

  useEffect(() => {
    const today = currentPuzzleNumber();
    refresh();
    let cancelled = false;
    const applySchedule = (days: readonly CatalogDay[]) => {
      schedule.current = new Map(days.map((day) => [day.puzzleNumber, slotsOf(day)]));
      setTotal(days.length);
      refresh();
    };
    fetchCatalog().then(({ days }) => {
      if (cancelled) return;
      applySchedule(days);
      // A copy reused from earlier in this visit may predate a deploy.
      return recheckCatalog().then((fresh) => {
        if (fresh && !cancelled) applySchedule(fresh.days);
      });
    }).catch((error) => {
      if (!cancelled) console.warn("Could not load the puzzle schedule for daily stats.", error);
    });
    // A sleeping tab may miss the midnight timer. Never leave yesterday's puzzles mounted.
    function checkDay() {
      if (currentPuzzleNumber() !== today) window.location.reload();
    }
    function sync(event: StorageEvent) {
      checkDay();
      if (!event.key || event.key === PROFILE_KEY || event.key === "dg:v2:results" || event.key.startsWith("dg:v3:")) {
        refresh();
      }
    }
    const timer = window.setTimeout(checkDay, msUntilNextPuzzle() + 50);
    window.addEventListener("pageshow", checkDay);
    document.addEventListener("visibilitychange", checkDay);
    window.addEventListener("storage", sync);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", checkDay);
      document.removeEventListener("visibilitychange", checkDay);
      window.removeEventListener("storage", sync);
    };
  }, [refresh]);

  return { player, refresh, total };
}
