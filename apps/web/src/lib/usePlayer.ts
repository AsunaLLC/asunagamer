import {
  type CatalogEntry,
  computePersonalStats,
  computeStats,
  type DailyManifest,
  MemoryStore,
  msUntilNextPuzzle,
} from "@purrhaps/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchCatalog, recheckCatalog } from "./cdn";
import { currentPuzzleNumber, parseRequestedPuzzleNumber } from "./day";
import { getProfile, PROFILE_KEY } from "./profile";
import { getResultStore, getStorage } from "./storage";

type Screen = "landing" | "play";

function readPlayer(screen: Screen, schedule: ReadonlyMap<number, string>) {
  const today = currentPuzzleNumber();
  const puzzleNumber = screen === "play" ? parseRequestedPuzzleNumber(window.location.search) ?? today : today;
  const store = getResultStore();
  const results = store.all();
  const scheduled = store.forgetStale(schedule);
  const personal = computePersonalStats(scheduled, today);
  const gameId = schedule.get(puzzleNumber);
  const allStats = computeStats(results, today);
  // Queue changes can put two historical results on the same number. Only current slots count for streaks.
  allStats.currentStreak = personal.stats.currentStreak;
  allStats.maxStreak = personal.stats.maxStreak;
  return {
    today,
    puzzleNumber,
    personal,
    allStats,
    history: results.sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt)),
    solved: scheduled.filter((r) => r.outcome === "won").length,
    profile: getProfile(),
    persistent: !(getStorage() instanceof MemoryStore),
    result: scheduled.find((r) => r.puzzleNumber === puzzleNumber) ?? null,
    hasBoard: !!gameId && store.loadGameState(gameId) !== null,
  };
}

export function usePlayer(screen: Screen) {
  const [player, setPlayer] = useState<ReturnType<typeof readPlayer> | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const schedule = useRef(new Map<number, string>());
  const active = useRef<DailyManifest | null>(null);
  const refresh = useCallback((manifest?: DailyManifest) => {
    if (manifest) active.current = manifest;
    // The loaded manifest takes precedence if a deploy occurs between requests.
    if (active.current) schedule.current.set(active.current.puzzleNumber, active.current.game.id);
    setPlayer(readPlayer(screen, schedule.current));
  }, [screen]);

  useEffect(() => {
    const today = currentPuzzleNumber();
    refresh();
    let cancelled = false;
    const applySchedule = (entries: CatalogEntry[]) => {
      schedule.current = new Map(entries.map((entry) => [entry.puzzleNumber, entry.game.id]));
      setTotal(entries.length);
      refresh();
    };
    fetchCatalog().then(({ entries }) => {
      if (cancelled) return;
      applySchedule(entries);
      // A copy reused from earlier in this visit may predate a deploy.
      return recheckCatalog().then((fresh) => {
        if (fresh && !cancelled) applySchedule(fresh.entries);
      });
    }).catch((error) => {
      if (!cancelled) console.warn("Could not load the game schedule for daily stats.", error);
    });
    // A sleeping tab may miss the midnight timer. Never leave yesterday's game mounted.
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
